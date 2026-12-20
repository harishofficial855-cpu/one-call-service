export const filterShowcaseServices = (services, gender = '', serviceCategory = 'All') =>
  services.filter((service) => {
    if (gender && service.gender !== 'all' && service.gender !== gender) return false;
    return serviceCategory === 'All' || service.serviceCategory === serviceCategory;
  });
