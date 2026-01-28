import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { config } from '../config';
import { AuthRequest } from '../middleware/auth';

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body;

  if (!email || !password || !fullName) {
    return res.status(400).json({ error: 'Email, password, and full name are required' });
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = new User({ email: email.toLowerCase(), passwordHash, fullName });
  await user.save();

  const token = jwt.sign({ userId: user._id.toString() }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as any,
  });

  res.status(201).json({
    token,
    user: { id: user._id, email: user.email, fullName: user.fullName, settings: user.settings },
  });
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign({ userId: user._id.toString() }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as any,
  });

  res.json({
    token,
    user: { id: user._id, email: user.email, fullName: user.fullName, settings: user.settings },
  });
}

export async function getMe(req: AuthRequest, res: Response) {
  const user = await User.findById(req.userId).select('-passwordHash');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
}

export async function updateSettings(req: AuthRequest, res: Response) {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { settings, notificationEmail } = req.body;
  if (settings) {
    user.settings = { ...user.settings, ...settings };
  }
  if (notificationEmail) {
    user.notificationEmail = notificationEmail;
  }

  await user.save();
  res.json({ user: { id: user._id, email: user.email, fullName: user.fullName, settings: user.settings } });
}
