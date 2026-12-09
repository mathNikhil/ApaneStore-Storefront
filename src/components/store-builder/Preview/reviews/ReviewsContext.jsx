import React, { createContext, useContext } from 'react';

// Everything the review pieces need (store id, API address, the logged-in
// customer's token, the tenant's colours) comes from here, so the product
// popups and layouts don't each have to pass it down. When there is no
// provider (for example the builder's own preview) reviews stay switched off.
const ReviewsContext = createContext({ enabled: false });

export const ReviewsProvider = ({ value, children }) => (
  <ReviewsContext.Provider value={value}>{children}</ReviewsContext.Provider>
);

export const useReviews = () => useContext(ReviewsContext);

export const reviewColors = (colors = {}) => ({
  primary: colors.primary || '#25D366',
  button: colors.button || colors.primary || '#25D366',
  buttonLabel: colors.buttonLabel || '#FFFFFF',
  head: colors.fontHeader || colors.font || '#191C1E',
  body: colors.fontBody || '#556067',
  border: colors.secondary || '#E0E3E6',
  bg: colors.background || '#FFFFFF',
});
