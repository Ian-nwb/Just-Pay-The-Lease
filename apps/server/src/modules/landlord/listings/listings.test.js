import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../../../app.js';
import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import User from '../../../shared/models/user.model.js';

let memoryServer;
const people = {};
const call = (who, method, path, body) => request(app)[method](path).set('Authorization', `Bearer ${jwt.sign({ id: people[who]._id, role: people[who].role }, process.env.JWT_SECRET)}`).send(body);

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'listings-isolated-test-secret';
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  for (const [key, role] of [['owner', 'landlord'], ['stranger', 'landlord'], ['tenant', 'tenant']]) people[key] = await User.create({ firstName: key, lastName: 'Test', email: `listings-${key}@example.test`, password: 'Password123!', role, status: 'active' });
});
afterAll(async () => { await mongoose.disconnect(); await memoryServer.stop(); });

it('lists only what this landlord can advertise, with status and inquiries', async () => {
  const property = await Property.create({ name: 'Narra', address: '1 Test St', city: 'Makati', landlord: people.owner._id });
  const vacant = await Unit.create({ label: 'Unit 1', property: property._id, monthlyRent: 9000, sqft: 20 });
  await Unit.create({ label: 'Unit 2', property: property._id, monthlyRent: 9000, sqft: 20, status: 'occupied', tenant: people.tenant._id });
  const site = (await call('owner', 'post', '/api/landlord/land/sites', { name: 'Highway lot', address: '2 Road', city: 'Lipa', province: 'Batangas', zoning: 'commercial', areaSqm: 1000 })).body.data;
  const parcel = (await call('owner', 'post', `/api/landlord/land/sites/${site.id}/parcels`, { label: 'Parcel A', areaSqm: 500 })).body.data;
  const list = async (who = 'owner') => (await call(who, 'get', '/api/landlord/listings')).body.data;

  expect((await list()).map((item) => [item.kind, item.name, item.status])).toEqual([['land', 'Parcel A', 'unlisted'], ['home', 'Unit 1', 'unlisted']]);

  await call('owner', 'put', `/api/landlord/properties/units/${vacant._id}/listing`, { published: true, headline: 'Nice flat', homeType: 'apartment' });
  await call('owner', 'put', `/api/landlord/land/parcels/${parcel.id}/listing`, { published: true, headline: 'Corner lot', askingRate: 10 });
  await request(app).post(`/api/homes/${vacant._id}/inquiries`).send({ name: 'Rina', email: 'r@example.test', message: 'Hi' });
  await request(app).post(`/api/listings/${parcel.id}/inquiries`).send({ companyName: 'Shop', contactName: 'Ana', email: 'a@example.test' });
  const items = await list();
  expect(items.find((item) => item.kind === 'home')).toMatchObject({ status: 'listed', rent: 9000, inquiries: { total: 1, fresh: 1 } });
  expect(items.find((item) => item.kind === 'land')).toMatchObject({ status: 'listed', rent: 5000, inquiries: { total: 1, fresh: 1 } });

  await Unit.updateOne({ _id: vacant._id }, { 'listing.published': false, 'listing.blockedReason': 'Fake photos.' });
  expect((await list())[0]).toMatchObject({ kind: 'home', status: 'blocked' });
  expect(await list('stranger')).toEqual([]);
  expect((await call('tenant', 'get', '/api/landlord/listings')).status).toBe(403);
});
