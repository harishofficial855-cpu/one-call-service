import express from 'express';
import mongoose from 'mongoose';
import {
  getAllLocations,
  getLocationById,
  searchLocations,
  resolveLocation,
  nearbyLocations,
  selectLocation,
  createLocation,
  updateLocation,
  deleteLocation,
} from '../controllers/locationController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

const validateLocationId = (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid location ID',
    });
  }
  next();
};

router.get('/', getAllLocations);
router.get('/search', searchLocations);
router.get('/resolve', resolveLocation);
router.get('/nearby', nearbyLocations);
router.post('/select', authMiddleware, selectLocation);
router.get('/:id', validateLocationId, getLocationById);
router.post('/', authMiddleware, roleMiddleware('admin'), createLocation);
router.put('/:id', authMiddleware, roleMiddleware('admin'), validateLocationId, updateLocation);
router.delete('/:id', authMiddleware, roleMiddleware('admin'), validateLocationId, deleteLocation);

export default router;
