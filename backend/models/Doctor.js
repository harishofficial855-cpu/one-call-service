import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const doctorSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    hospitalName: { type: String, required: true, trim: true, maxlength: 160 },
    hospitalAddress: { type: String, trim: true, maxlength: 500, default: '' },
    hospitalEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
    hospitalPhone: { type: String, trim: true, maxlength: 30, default: '' },
    specialization: { type: String, required: true, trim: true, maxlength: 120 },
    qualification: { type: String, required: true, trim: true, maxlength: 200 },
    yearsOfExperience: { type: Number, required: true, min: 0, max: 70 },
    medicalRegistrationNumber: { type: String, required: true, trim: true, maxlength: 100, unique: true },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    isAvailable: { type: Boolean, default: false },
    availability: { type: String, trim: true, maxlength: 500, default: '' },
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    verificationStatus: { type: String, enum: ['Pending', 'Verified', 'Rejected'], default: 'Pending' },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

doctorSchema.pre('save', async function hashDoctorPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

doctorSchema.methods.matchPassword = function matchPassword(password) {
  return bcrypt.compare(password, this.password);
};

doctorSchema.index({ approvalStatus: 1, verificationStatus: 1, isAvailable: 1 });
doctorSchema.index({ hospitalId: 1 });

export default mongoose.model('Doctor', doctorSchema);
