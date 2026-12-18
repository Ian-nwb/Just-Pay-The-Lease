export const HOME_TYPES = { apartment: 'Apartment', condo: 'Condo', house: 'House', townhouse: 'Townhouse', studio: 'Studio', room: 'Room' };
const count = (value, one) => `${value} ${value === 1 ? one : `${one}s`}`;
export const bedroomsOf = ({ bedrooms }) => (bedrooms ? count(bedrooms, 'bedroom') : 'No separate bedroom');
export const bathroomsOf = ({ bathrooms }) => count(bathrooms, 'bathroom');
