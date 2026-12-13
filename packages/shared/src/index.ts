export {
  clampDiscount,
  formatPaisa,
  PAISA_PER_TAKA,
  parseTakaToPaisa,
  percentOff,
} from "./money";
export { normalizeBdPhone } from "./phone";
export {
  assertTransition,
  canTransitionFulfillment,
  canTransitionOrder,
  canTransitionPayment,
  FULFILLMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "./order-state";
export type { FulfillmentStatus, OrderStatus, PaymentStatus } from "./order-state";
export { BRAND } from "./brand";
export { bdMobile11, courierTrackingUrl } from "./courier-links";
export {
  contactFromPhoneFields,
  defaultStoreBrand,
  digitsOnly,
} from "./store-brand";
export type { StoreBrand } from "./store-brand";
export { categoryBySlug, INITIAL_CATEGORIES, INITIAL_MATERIALS } from "./catalog";
export {
  colorSwatch,
  defaultColorStocks,
  guessColorsFromProductName,
  normalizeProductColor,
  parseColorStocks,
  PRODUCT_COLOR_OPTION,
  PRODUCT_COLORS,
  productColorMeta,
} from "./colors";
export type { ProductColorName, ProductColorOption, ProductColorStock } from "./colors";
export {
  colorOptionsFor,
  galleryFor,
  imagesForColor,
  productBySlug,
  productsByCategory,
  searchProducts,
  SHOWCASE_PRODUCTS,
  toProductView,
} from "./showcase";
export type { LeatherTone, ProductKind, ProductView, ShowcaseProduct } from "./showcase";
export type { InitialCategory } from "./catalog";
export { QUEUE_NAMES, QUEUES } from "./queues";
export type { QueueName } from "./queues";
export { bdPhoneSchema, slugSchema, takaAmountSchema } from "./schemas";
export {
  defaultFlashSale,
  endsAtFromDurationHours,
  flashDiscountPaisa,
  flashSaleCountdown,
  flashSaleItemForSlug,
  flashSalePricePaisa,
  flashSaleProducts,
  isFlashSaleItemLive,
  isFlashSaleLive,
  normalizeFlashSale,
  serializeFlashSale,
} from "./flash-sale";
export type { FlashSaleConfig, FlashSaleCountdown, FlashSaleItem } from "./flash-sale";
export {
  couponValueLabel,
  eligibleLinePaisa,
  normalizeCouponCode,
  quoteCoupon,
} from "./coupon";
export type {
  CouponCartLine,
  CouponLineDiscount,
  CouponMath,
  CouponQuote,
  CouponScopeKind,
  CouponTypeKind,
} from "./coupon";
export { isSupportedVideoUrl, parseVideoEmbed, resolveVideoEmbed } from "./video-embed";
export type { VideoEmbed, VideoProvider } from "./video-embed";
export {
  DEFAULT_ABOUT,
  DEFAULT_FEATURED,
  DEFAULT_HERO_SLIDES,
  DEFAULT_POLICIES,
  DEFAULT_TRUST,
  isStorefrontImageSrc,
  POLICY_SLUGS,
  readStorefrontDraft,
} from "./storefront-content";
export type {
  AboutContent,
  FeaturedCard,
  HeroSlide,
  PolicyDraft,
  PolicySlug,
  StorefrontDraft,
  TrustItem,
} from "./storefront-content";
export { BD_DISTRICTS, divisionForDistrict } from "./bd-geo";
export type { BdDistrict } from "./bd-geo";
export { isLoopbackHost, originFromProxyHeaders, storefrontOriginFrom } from "./public-origin";
export { blankLanding, cleanLandingHref, cleanLandingImage, normalizeLandingList } from "./landing-page";
export type {
  LandingBenefit,
  LandingFaq,
  LandingPage,
  LandingQuote,
  LandingStat,
} from "./landing-page";

