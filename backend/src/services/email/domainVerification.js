import dns from 'node:dns/promises';

const txt = async (name) => {
  try {
    return (await dns.resolveTxt(name)).map((r) => r.join(''));
  } catch {
    return [];
  }
};

/** Looks up SPF, DMARC and (optionally) a DKIM selector record for the sender domain. */
export async function verifyDomain(domain, dkimSelector) {
  const [root, dmarc, dkim] = await Promise.all([
    txt(domain),
    txt(`_dmarc.${domain}`),
    dkimSelector ? txt(`${dkimSelector}._domainkey.${domain}`) : Promise.resolve([]),
  ]);
  const spf = root.find((r) => r.toLowerCase().startsWith('v=spf1'));
  const dm = dmarc.find((r) => r.toUpperCase().startsWith('V=DMARC1'));
  const dk = dkim.find((r) => /v=dkim1|p=/i.test(r));
  const checks = {
    spf: { ok: !!spf, record: spf || null, hint: spf ? undefined : 'Add a TXT record starting with "v=spf1" that includes your provider.' },
    dmarc: { ok: !!dm, record: dm || null, hint: dm ? undefined : 'Add a TXT record at _dmarc.' + domain + ' (e.g. "v=DMARC1; p=none").' },
    dkim: dkimSelector ? { ok: !!dk, record: dk ? dk.slice(0, 80) + '…' : null, hint: dk ? undefined : `No DKIM record at ${dkimSelector}._domainkey.${domain}` } : { ok: false, record: null, hint: 'Provide your DKIM selector to check it.' },
  };
  const passed = [checks.spf.ok, checks.dkim.ok, checks.dmarc.ok].filter(Boolean).length;
  return { domain, status: passed === 3 ? 'verified' : passed > 0 ? 'partial' : 'unverified', checks };
}
