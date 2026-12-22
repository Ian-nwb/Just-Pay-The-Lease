import net from 'net';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';
import { createTenant } from '../landlord/tenantdirectory/tenantdirectory.service.js';

let mongoServer;
let smtp;
const mails = [];

/** Just enough SMTP to capture what the app sends. */
const captureServer = () => net.createServer((socket) => {
  let body = null;
  socket.write('220 test\r\n');
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    const text = chunk.toString();
    if (body !== null) {
      body += text;
      if (body.endsWith('\r\n.\r\n')) { mails.push(body.replace(/=\r\n/g, '').replace(/=3D/g, '=')); body = null; socket.write('250 ok\r\n'); }
    } else if (/^AUTH/i.test(text)) socket.write('235 ok\r\n');
    else if (/^EHLO/i.test(text)) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
    else if (/^DATA/i.test(text)) { body = ''; socket.write('354 go\r\n'); }
    else if (/^QUIT/i.test(text)) socket.end('221 bye\r\n');
    else socket.write('250 ok\r\n');
  });
});

beforeAll(async () => {
  smtp = captureServer();
  await new Promise((resolve) => { smtp.listen(0, '127.0.0.1', resolve); });
  Object.assign(process.env, {
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SECURE: 'false', SMTP_USER: 'test', SMTP_PASS: 'test',
    CLIENT_URL: 'https://app.example.com,https://admin.example.com', JWT_SECRET: process.env.JWT_SECRET || 'test-jwt-secret-key-12345',
  });
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
  await new Promise((resolve) => { smtp.close(resolve); });
});

describe('Password safety', () => {
  const person = (email, password) => ({ firstName: 'Ana', lastName: 'Cruz', role: 'tenant', email, password });

  it('builds reset links from CLIENT_URL, never from the request', async () => {
    await User.create(person('reset@example.com', 'Password123!'));
    const res = await request(app).post('/api/auth/forgot-password').set('Origin', 'https://attacker.vercel.app').send({ email: 'reset@example.com' });
    expect(res.status).toBe(200);
    expect(mails.at(-1)).toContain('https://app.example.com/reset-password?token=');
    expect(mails.at(-1)).not.toContain('attacker');
  });

  it('refuses the old shared starter password and emails a link instead', async () => {
    await User.create(person('old@example.com', 'jptl2026'));
    const before = mails.length;
    const res = await request(app).post('/api/auth/login').send({ email: 'old@example.com', password: 'jptl2026' });
    expect(res.status).toBe(403);
    expect(res.body.token).toBeUndefined();
    expect(mails.length).toBe(before + 1);
    const signup = await request(app).post('/api/auth/signup/tenant').send(person('new@example.com', 'JPTL2026'));
    expect(signup.status).toBe(400);
  });

  it('gives every resident a different password, whatever the client sends', async () => {
    const landlord = await User.create({ ...person('host@example.com', 'Password123!'), role: 'landlord' });
    const add = (email) => createTenant(landlord._id, { firstName: 'Ben', lastName: 'Lim', email, tempPassword: 'jptl2026' });
    const [one, two] = [await add('one@example.com'), await add('two@example.com')];
    expect(one.temporaryPassword).toMatch(/^JPTL-[a-z]{8}-\d{4}$/);
    expect(one.temporaryPassword).not.toBe(two.temporaryPassword);
    const res = await request(app).post('/api/auth/login').send({ email: 'one@example.com', password: one.temporaryPassword });
    expect(res.status).toBe(200);
  });
});
