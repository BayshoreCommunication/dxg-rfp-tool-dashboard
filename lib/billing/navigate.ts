// The page leaves for Stripe's own checkout or billing page. Its own module so tests can stand in for it.
export const leaveForStripe = (url: string): void => {
  window.location.assign(url);
};
