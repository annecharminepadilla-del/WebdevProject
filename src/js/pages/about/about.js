import "../../utils/layout.js";
import { getActiveProducts } from "../../services/productService.js";
import { getActivePromotionProducts } from "../../utils/promotions.js";
import { mount } from "../../utils/utils.js";
import { routes } from "../../utils/routes.js";
import SectionHeader from "../../components/common/SectionHeader.js";
import BentoCard from "../../components/common/BentoCard.js";
import FeatureCard from "../../components/common/FeatureCard.js";

let products = [];
try {
  products = await getActiveProducts();
} catch (err) {
  console.warn("About page failed to fetch live catalog metrics:", err);
}

const asset = (file) => new URL(`../../../assets/images/${file}`, import.meta.url).href;

// Real catalog metrics derived directly from products.js
const totalProducts = products.length;
const categoryCount = new Set(products.map((p) => p.category)).size;
const discountedCount = getActivePromotionProducts(products).length;

// Hero CTAs
mount(
  "about-hero-actions",
  `
    <a href="${routes.shop()}" class="btn btn-primary btn-lg">Start shopping</a>
    <a href="${routes.deals()}" class="btn btn-soft btn-lg">Explore deals</a>
  `
);

// Bento Grid Brand Showcase
const bentoItems = [
  {
    span: "wide",
    tone: "dark-green",
    icon: "bag",
    tag: "Our Marketplace",
    title: "Everything you need in one place",
    text: "Trendora brings different product categories together in one straightforward shopping destination—from tech gear to wardrobe staples.",
    stat: { value: `${categoryCount} categories`, label: `${totalProducts} curated products` },
    image: asset("Bagpack.png"),
    imageAlt: "Canvas backpack",
    href: routes.shop(),
    ctaLabel: "Browse catalog",
  },
  {
    span: "standard",
    tone: "surface",
    icon: "headset",
    tag: "Gadgets & Audio",
    title: "Built for work and play",
    text: "Discover wireless audio, mechanical keyboards, and everyday tech essentials.",
    image: asset("headphones.png"),
    imageAlt: "Wireless headphones",
    href: routes.shop({ category: "Gadgets" }),
    ctaLabel: "Shop gadgets",
  },
  {
    span: "standard",
    tone: "lavender",
    icon: "shirt",
    tag: "Fashion & Lifestyle",
    title: "Clean, wearable staples",
    text: "Explore tees, denim, and accessories designed for comfortable daily wear.",
    image: asset("Polo.png"),
    imageAlt: "Folded polo shirts",
    href: routes.shop({ category: "Clothing" }),
    ctaLabel: "Shop fashion",
  },
  {
    span: "standard",
    tone: "surface",
    icon: "gpu",
    tag: "Gaming & GPUs",
    title: "GTA VI ready hardware",
    text: "High-VRAM graphics cards built for smooth 1440p and 4K open-world gaming.",
    image: asset("Watch.png"),
    imageAlt: "Next-gen gaming hardware",
    href: routes.shop({ category: "Gaming" }),
    ctaLabel: "Shop gaming",
  },
  {
    span: "standard",
    tone: "soft-green",
    icon: "tag",
    tag: "Great Value",
    title: "Accessible everyday pricing",
    text: "Fair prices and dedicated seasonal offers so you can get more out of every find.",
    stat: { value: `${discountedCount} deals`, label: "active right now" },
    href: routes.deals(),
    ctaLabel: "See current deals",
  },
  {
    span: "wide",
    tone: "surface",
    icon: "search",
    tag: "Convenient Shopping",
    title: "Browse, filter, and shop with ease",
    text: "Explore categories, compare ratings, filter by price, and add favorites to your cart without clutter or guesswork.",
    image: asset("Shoe.png"),
    imageAlt: "Running shoes",
    href: routes.shop(),
    ctaLabel: "Open shop",
  },
];

mount(
  "bento-head",
  SectionHeader({
    title: "Inside Trendora",
    subtitle: "What we bring together and how our store is built for everyday discovery",
  })
);
mount("bento-grid", bentoItems.map(BentoCard).join(""));

// What Makes Trendora Different
const differentiators = [
  {
    icon: "shield",
    title: "Curated Product Selection",
    text: "A focused catalog across gadgets, clothing, footwear, bags, accessories, and gaming.",
  },
  {
    icon: "cart",
    title: "Convenient Online Shopping",
    text: "Clean product pages, clear pricing, and a straightforward cart experience.",
  },
  {
    icon: "tag",
    title: "Accessible Deals",
    text: "Dedicated offers and transparent price comparisons on popular items.",
  },
  {
    icon: "search",
    title: "Easy Product Discovery",
    text: "Filter by category, price range, and customer rating in seconds.",
  },
  {
    icon: "watch",
    title: "Customer-Focused Experience",
    text: "Designed for clarity and speed on desktop, tablet, and mobile.",
  },
];

mount(
  "different-head",
  SectionHeader({
    title: "What makes Trendora different?",
    subtitle: "A shopping experience built around clarity, value, and convenience",
  })
);
mount("different-features", differentiators.map(FeatureCard).join(""));

// Closing CTA actions
mount(
  "about-closing-actions",
  `
    <a href="${routes.shop()}" class="btn btn-light btn-lg">Start Shopping</a>
    <a href="${routes.deals()}" class="btn btn-ghost btn-lg">Explore Deals</a>
  `
);
