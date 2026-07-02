import express from 'express';
import { z } from 'zod';
import {
  addContact,
  deleteContact,
  listContacts,
  updateContact,
} from '../../utils/inMemoryStore.js';
import { fail, ok } from '../../utils/http.js';
import { validate } from '../../utils/validate.js';

const router = express.Router();

const contactSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(6),
  relation: z.string().default('trusted'),
});

router.get('/me/contacts', (req, res) => {
  return ok(req, res, listContacts(req.user.sub));
});

router.post('/me/contacts', (req, res) => {
  const payload = validate(contactSchema, req.body);
  return ok(req, res, addContact(req.user.sub, payload), 201);
});

router.put('/me/contacts/:contactId', (req, res) => {
  const payload = validate(contactSchema.partial(), req.body);
  const updated = updateContact(req.user.sub, req.params.contactId, payload);
  if (!updated) return fail(req, res, 'NOT_FOUND', 'Contact not found', 404);
  return ok(req, res, updated);
});

router.delete('/me/contacts/:contactId', (req, res) => {
  deleteContact(req.user.sub, req.params.contactId);
  return ok(req, res, { deleted: true });
});

export default router;
