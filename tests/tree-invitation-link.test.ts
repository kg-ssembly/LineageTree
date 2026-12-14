import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTreeInvitationLink, buildTreeInvitationMessage, buildWhatsAppShareUrl, parseTreeInvitationIdentifier } from '../components/tree-invitation-link';

test('WhatsApp share URL carries the whole invitation message, encoded', () => {
  const link = buildTreeInvitationLink('tree 1');
  const message = buildTreeInvitationMessage('Mfubha & Dlamini', link);
  assert.equal(message, 'Join our family tree "Mfubha & Dlamini" on Lineage Tree: https://lineagetree.web.app/join/tree%201');
  const url = buildWhatsAppShareUrl(message);
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.equal(decodeURIComponent(url.slice('https://wa.me/?text='.length)), message);
  assert.equal(parseTreeInvitationIdentifier(link), 'tree 1');
});

test('invitation message accepts a translated template and a blank tree name', () => {
  assert.equal(buildTreeInvitationMessage('  ', 'L', 'Sluit aan by {treeName}: {link}'), 'Sluit aan by Lineage Tree: L');
});
