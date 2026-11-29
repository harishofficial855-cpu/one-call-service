export const HOSPITAL_SERVICE_CATEGORIES = [
  {
    name: 'Hospital Facility Services',
    services: [
      'Housekeeping',
      'Hospital Deep Cleaning',
      'Facility Management',
      'Pest Control',
      'Gardening and Landscaping',
    ],
  },
  {
    name: 'Hospital Maintenance Services',
    services: [
      'Electrical Maintenance',
      'Plumbing',
      'AC and HVAC Maintenance',
      'Lift Maintenance',
      'Biomedical Equipment Maintenance',
    ],
  },
  {
    name: 'Hospital Support Services',
    services: [
      'Security Services',
      'Patient Attendants',
      'Laundry Services',
      'Medical Waste Management',
    ],
  },
  {
    name: 'Other Hospital Requirements',
    services: [
      'Hospital Construction and Renovation',
      'Painting',
      'Water Supply Services',
      'Equipment Repair and Maintenance',
    ],
  },
];

export const HOSPITAL_SERVICE_NAMES = HOSPITAL_SERVICE_CATEGORIES.flatMap(
  (category) => category.services
);
