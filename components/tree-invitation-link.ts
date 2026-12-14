export function buildTreeInvitationLink(treeId: string) {
  return `https://lineagetree.web.app/join/${encodeURIComponent(treeId)}`;
}

export function parseTreeInvitationIdentifier(input: string) {
  const value = input.trim();
  if (!value.includes('://')) return value;
  const match = /^(?:https:\/\/(?:lineagetree\.web\.app|lineagetree\.firebaseapp\.com)\/join\/|lineagetree:\/\/join\/)([^/?#]+)\/?$/.exec(value);
  if (!match) throw new Error('Use a Lineage Tree invitation link, username, email, or tree ID.');
  const id = decodeURIComponent(match[1]);
  if (!id || id.includes('/')) throw new Error('This invitation link is invalid.');
  return id;
}

/** The text sent with an invitation link, e.g. through WhatsApp or the share sheet. */
export function buildTreeInvitationMessage(treeName: string, link: string, template = 'Join our family tree "{treeName}" on Lineage Tree: {link}') {
  return template.replace('{treeName}', treeName.trim() || 'Lineage Tree').replace('{link}', link);
}

/** A wa.me link opens WhatsApp (app or web) with the message filled in, choosing the chat there. */
export function buildWhatsAppShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
