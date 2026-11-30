import Location from '../models/Location.js';

const serviceLocations = [
  {
    name: 'Warangal City Centre',
    area: 'Warangal',
    locality: 'Warangal City Centre',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506002',
    latitude: 17.9820644,
    longitude: 79.5970954,
  },
  {
    name: 'Hanamkonda',
    area: 'Hanamkonda',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506001',
    latitude: 18.0068629,
    longitude: 79.5578719,
  },
  {
    name: 'Bheemaram',
    area: 'Bheemaram',
    locality: 'Bhemmaram',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506009',
    latitude: 18.0347354,
    longitude: 79.539208,
  },
  {
    name: 'Hasanparthi',
    area: 'Hasanparthi',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506371',
    latitude: 18.0660882,
    longitude: 79.5241325,
  },
  {
    name: 'Kakatiya University Area',
    area: 'Kakatiya University Area',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506009',
    latitude: 18.0269402,
    longitude: 79.5530323,
  },
  {
    name: 'Kukatpally',
    area: 'Kukatpally',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500072',
    latitude: 17.4930841,
    longitude: 78.4054408,
  },
  {
    name: 'Jubilee Hills',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500033',
    latitude: 17.4308362,
    longitude: 78.4102882,
  },
];

export const ensureConfiguredServiceLocations = async () => {
  const operations = serviceLocations.map((location) => ({
    updateOne: {
      filter: { name: location.name },
      update: {
        $set: {
          ...location,
          coordinates: {
            type: 'Point',
            coordinates: [location.longitude, location.latitude],
          },
        },
        $setOnInsert: { isActive: true },
      },
      upsert: true,
    },
  }));

  await Location.bulkWrite(operations, { ordered: true });
  await Location.updateMany(
    {
      name: { $in: serviceLocations.map(({ name }) => name) },
      isActive: { $exists: false },
    },
    { $set: { isActive: true } }
  );
};

export { serviceLocations };
