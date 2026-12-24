import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');

function loadRulesText(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, 'utf8');
  return fs.readFileSync(draftPath, 'utf8');
}

test('Firestore rules enforce default-deny catch-all and rules_version 2', () => {
  const rules = loadRulesText();
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Firestore rules enforce email_verified, owner isolation, and path ID validation', () => {
  const rules = loadRulesText();
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
});

test('Firestore rules enforce validation blueprints on every collection and action-based updates', () => {
  const rules = loadRulesText();
  for (const fn of ['isValidUserProfile', 'isValidCategory', 'isValidTask', 'isValidNotificationLog']) {
    assert.match(rules, new RegExp(`function ${fn}\\(`));
  }
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /allow update: if false;/); // Immutable notification logs
});

test('Firestore rules cover all 4 blueprint collections with Master Gate exists() check', () => {
  const rules = loadRulesText();
  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/categories\/\{categoryId\}/);
  assert.match(rules, /match \/tasks\/\{taskId\}/);
  assert.match(rules, /match \/notifications\/\{notificationId\}/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
});

test('Firestore rules guard every element of task links and images arrays against unsafe payloads', () => {
  const rules = loadRulesText();
  assert.match(rules, /function isValidLinkItem\(/);
  assert.match(rules, /function isValidLinksList\(/);
  assert.match(rules, /function isValidImageItem\(/);
  assert.match(rules, /function isValidImagesList\(/);
  assert.match(rules, /isValidLinkItem\(links\[9\]\)/);
  assert.match(rules, /isValidImageItem\(images\[3\]\)/);
  assert.match(rules, /data\.reminderMinutesBefore >= 0/);
  assert.match(rules, /incoming\(\)\.notified == existing\(\)\.notified \|\| incoming\(\)\.notified == false/);
});


