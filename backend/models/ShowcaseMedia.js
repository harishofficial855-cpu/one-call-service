import mongoose from 'mongoose';

const showcaseMediaSchema = new mongoose.Schema(
  {
    gridFsId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    purpose: { type: String, enum: ['hero', 'service'], required: true },
    mimeType: { type: String, required: true, maxlength: 80 },
    size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
  },
  { timestamps: true, collection: 'showcasemedia' }
);

export default mongoose.model('ShowcaseMedia', showcaseMediaSchema);
