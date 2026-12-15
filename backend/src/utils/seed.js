import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User, Contact, ContactList, EmailAccount } from '../models/index.js';
import { seedDefaultTemplates } from './defaultTemplates.js';
import { logger } from '../config/logger.js';

// Creates a demo workspace: user, lists, contacts across several time zones, default templates and (if demo mode) a demo provider.
await connectDB();
const email = 'demo@mailflow.local';
let user = await User.findOne({ email });
if (!user) {
  user = await User.create({
    name: 'Demo Admin', email, passwordHash: await bcrypt.hash('Demo@12345', 12), role: 'admin',
    settings: { workspaceName: 'Demo Workspace', companyName: 'Demo Company', companyAddress: '1 Example Street, Mumbai, India', defaultTimeZone: 'Asia/Kolkata' },
  });
}
await seedDefaultTemplates(user._id);

const listDefs = { 'India Clients': 'Asia/Kolkata', 'USA Clients': 'America/New_York', 'Travel Agencies': 'Europe/London', 'Newsletter Subscribers': 'UTC' };
const lists = {};
for (const name of Object.keys(listDefs)) lists[name] = await ContactList.findOneAndUpdate({ userId: user._id, name }, { $setOnInsert: { userId: user._id, name } }, { upsert: true, new: true });

const people = [
  ['Aarav', 'Sharma', 'India Clients', 'Asia/Kolkata', 'India'], ['Priya', 'Patel', 'India Clients', 'Asia/Kolkata', 'India'],
  ['John', 'Miller', 'USA Clients', 'America/New_York', 'United States'], ['Emily', 'Davis', 'USA Clients', 'America/Los_Angeles', 'United States'],
  ['Mike', 'Brown', 'USA Clients', 'America/Chicago', 'United States'], ['Sara', 'Khan', 'Travel Agencies', 'Asia/Dubai', 'United Arab Emirates'],
  ['Oliver', 'Smith', 'Travel Agencies', 'Europe/London', 'United Kingdom'], ['Lena', 'Wong', 'Newsletter Subscribers', 'Asia/Singapore', 'Singapore'],
];
// example.test addresses are reserved and never deliverable - safe for demos
for (const [first, last, list, tz, country] of people) {
  const e = `${first}.${last}@example.test`.toLowerCase();
  await Contact.updateOne({ userId: user._id, email: e }, { $setOnInsert: { userId: user._id, email: e, firstName: first, lastName: last, company: `${last} & Co`, timeZone: tz, country, lists: [lists[list]._id], tags: ['demo'], consentStatus: 'granted', consentSource: 'seed data', consentAt: new Date(), subscriptionStatus: 'subscribed' } }, { upsert: true });
}
if (env.EMAIL_DEMO_MODE && !(await EmailAccount.exists({ userId: user._id }))) {
  await EmailAccount.create({ userId: user._id, name: 'Demo provider (no delivery)', provider: 'demo', senderEmail: 'demo@mailflow.local', senderName: 'MailConnect Demo', isDefault: true, dailyLimit: 0 });
}
logger.info(`Seed complete. Login: ${email} / Demo@12345`);
await mongoose.disconnect();
