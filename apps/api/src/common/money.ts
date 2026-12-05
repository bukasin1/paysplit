const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
});

/** 1234550 kobo -> "₦12,345.50" */
export const formatNaira = (kobo: number) => naira.format(kobo / 100);
