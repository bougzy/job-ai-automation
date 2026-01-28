import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  fullName: string;
  notificationEmail?: string;
  settings: {
    autoApplyEnabled: boolean;
    maxDailyApplications: number;
    atsScoreThreshold: number;
    notifyOnApplication: boolean;
    notifyOnResponse: boolean;
    notifyOnJobMatch: boolean;
    autoApplyCategories: string[];
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    notificationEmail: { type: String, lowercase: true, trim: true },
    settings: {
      autoApplyEnabled: { type: Boolean, default: false },
      maxDailyApplications: { type: Number, default: 25, min: 1, max: 50 },
      atsScoreThreshold: { type: Number, default: 60, min: 0, max: 100 },
      notifyOnApplication: { type: Boolean, default: true },
      notifyOnResponse: { type: Boolean, default: true },
      notifyOnJobMatch: { type: Boolean, default: true },
      autoApplyCategories: [{ type: String }],
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
