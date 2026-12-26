import { randomUUID } from 'expo-crypto';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import type { Turn } from './messages';

export type Conversation = { id: string; model: string; turns: Turn[]; share: boolean; accessChosen?: boolean };
export type ChatRow = { id: string; title: string; updated: number };
let database: SQLiteDatabase | undefined;

function db() {
  if (!database) {
    const connection = openDatabaseSync('savia-chats.db');
    connection.execSync(`CREATE TABLE IF NOT EXISTS chats (
      owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL,
      content TEXT NOT NULL, PRIMARY KEY(owner, id)
    )`);
    database = connection;
  }
  return database;
}

export function newChat(model = ''): Conversation {
  return { id: randomUUID(), model, turns: [], share: false };
}
export function listChats(owner: string) {
  return db().getAllSync<ChatRow>('SELECT id, title, updated FROM chats WHERE owner = ? ORDER BY updated DESC', owner);
}
export function readChat(owner: string, id: string) {
  const row = db().getFirstSync<{ content: string }>('SELECT content FROM chats WHERE owner = ? AND id = ?', owner, id);
  return row ? JSON.parse(row.content) as Conversation : newChat();
}
export function saveChat(owner: string, chat: Conversation) {
  const first = chat.turns[0];
  if (!first) return;
  const title = (first.text || first.files?.[0] || '').replace(/\s+/g, ' ').slice(0, 75);
  db().runSync('INSERT OR REPLACE INTO chats(owner,id,title,updated,content) VALUES (?,?,?,?,?)',
    owner, chat.id, title, Date.now(), JSON.stringify(chat));
}
export function deleteChat(owner: string, id: string) {
  db().runSync('DELETE FROM chats WHERE owner = ? AND id = ?', owner, id);
}
