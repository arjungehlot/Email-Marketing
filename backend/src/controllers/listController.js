import mongoose from 'mongoose';
import { ContactList, Contact } from '../models/index.js';
import { HttpError, asyncHandler, parsePagination, pageMeta, escapeRegex } from '../utils/helpers.js';

export const listLists = asyncHandler(async (req, res) => {
  const filter = { userId: req.user._id };
  if (req.query.search) filter.name = new RegExp(escapeRegex(req.query.search), 'i');
  const lists = await ContactList.find(filter).sort({ name: 1 }).lean();
  const counts = await Contact.aggregate([
    { $match: { userId: req.user._id, lists: { $in: lists.map((l) => l._id) } } },
    { $unwind: '$lists' },
    { $group: { _id: '$lists', total: { $sum: 1 }, subscribed: { $sum: { $cond: [{ $and: [{ $eq: ['$subscriptionStatus', 'subscribed'] }, { $eq: ['$consentStatus', 'granted'] }] }, 1, 0] } } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c]));
  res.json({ data: lists.map((l) => ({ ...l, contactCount: map.get(String(l._id))?.total || 0, eligibleCount: map.get(String(l._id))?.subscribed || 0 })) });
});

export const createList = asyncHandler(async (req, res) => {
  const list = await ContactList.create({ ...req.body, userId: req.user._id });
  res.status(201).json({ data: list });
});

export const updateList = asyncHandler(async (req, res) => {
  const list = await ContactList.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, req.body, { new: true, runValidators: true });
  if (!list) throw new HttpError(404, 'List not found');
  res.json({ data: list });
});

export const deleteList = asyncHandler(async (req, res) => {
  const list = await ContactList.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!list) throw new HttpError(404, 'List not found');
  await Contact.updateMany({ userId: req.user._id, lists: list._id }, { $pull: { lists: list._id } }); // contacts are kept
  res.json({ message: 'List deleted. Its contacts were kept.' });
});

export const listMembers = asyncHandler(async (req, res) => {
  const list = await ContactList.findOne({ _id: req.params.id, userId: req.user._id });
  if (!list) throw new HttpError(404, 'List not found');
  const { page, limit, skip } = parsePagination(req.query);
  const filter = { userId: req.user._id, lists: new mongoose.Types.ObjectId(req.params.id) };
  if (req.query.search) {
    const re = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ firstName: re }, { lastName: re }, { email: re }];
  }
  if (req.query.status) filter.subscriptionStatus = req.query.status;
  const [data, total] = await Promise.all([Contact.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean({ flattenMaps: true }), Contact.countDocuments(filter)]);
  res.json({ list, data, pagination: pageMeta(page, limit, total) });
});

export const addMembers = asyncHandler(async (req, res) => {
  if (!(await ContactList.exists({ _id: req.params.id, userId: req.user._id }))) throw new HttpError(404, 'List not found');
  const r = await Contact.updateMany({ _id: { $in: req.body.contactIds }, userId: req.user._id }, { $addToSet: { lists: req.params.id } });
  res.json({ affected: r.modifiedCount });
});

export const removeMembers = asyncHandler(async (req, res) => {
  if (!(await ContactList.exists({ _id: req.params.id, userId: req.user._id }))) throw new HttpError(404, 'List not found');
  const r = await Contact.updateMany({ _id: { $in: req.body.contactIds }, userId: req.user._id }, { $pull: { lists: req.params.id } });
  res.json({ affected: r.modifiedCount });
});
