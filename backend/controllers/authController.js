import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

const generateToken = (user) => {
  return signJwtToken({
    id: user._id,
    email: user.email,
    role: user.role,
  });
};

export const register = asyncHandler(async (req, res) => {
  const {
    name, email, password, phone, role,
    serviceCategory, serviceName, experience,
    serviceLocation, address, servicePrice,
    availableTime, serviceDescription,
    profilePhoto, idProof,
  } = req.body;

  if (!name || !email || !password || !phone) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  if (role && !['customer', 'provider'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid account role' });
  }

  if (password !== req.body.confirmPassword) {
    return res.status(400).json({ success: false, message: 'Passwords do not match' });
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({ success: false, message: 'Email already registered' });
  }

  const userData = {
    name, email, password, phone,
    role: role || 'customer',
    profilePhoto: profilePhoto || '',
    address: typeof address === 'string' ? { street: address } : address,
  };

  if (role === 'provider') {
    Object.assign(userData, {
      serviceCategory, serviceName, experience,
      serviceLocation, servicePrice, availableTime,
      serviceDescription, idProof,
      address: typeof address === 'string' ? { street: address } : address,
    });
  }

  const user = new User(userData);
  await user.save();

  const token = generateToken(user);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      profilePhoto: user.profilePhoto,
      address: user.address,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required',
    });
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    });
  }

  const token = generateToken(user);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      profilePhoto: user.profilePhoto,
      address: user.address,
    },
  });
});

export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  res.status(200).json({
    success: true,
    user,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, profilePhoto, address } = req.body;
  const updates = { updatedAt: Date.now() };
  if (name !== undefined) updates.name = name;
  if (phone !== undefined) updates.phone = phone;
  if (profilePhoto !== undefined) updates.profilePhoto = profilePhoto;
  if (address !== undefined) updates.address = address;

  const user = await User.findByIdAndUpdate(req.user.id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    user,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user.id).select('+password');

  const isPasswordCorrect = await user.matchPassword(currentPassword);

  if (!isPasswordCorrect) {
    return res.status(401).json({
      success: false,
      message: 'Current password is incorrect',
    });
  }

  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
  });
});
