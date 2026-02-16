import type { FileRoutesByTo } from "@/routeTree.gen";

export interface TourStep {
  route: keyof FileRoutesByTo;
  targetSelector: string;
  title: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    route: "/",
    targetSelector: "aside nav",
    title: "Sidebar Navigation",
    description:
      "This is your main menu. Jump between Daily Briefing, Discover, Trade Planner, Portfolio, and Watchlists. Use Alt+1–5 for quick keyboard access.",
  },
  {
    route: "/",
    targetSelector: "[data-tour='market-overview']",
    title: "Market Overview",
    description:
      "Start your day here — see major index performance and VIX volatility at a glance to gauge overall market sentiment.",
  },
  {
    route: "/",
    targetSelector: "[data-tour='top-setups']",
    title: "Top Setups",
    description:
      "Today's best trade opportunities ranked by confidence. Click any card to learn more or hit 'Plan Trade' to start sizing a position.",
  },
  {
    route: "/discover",
    targetSelector: "[data-tour='setup-grid']",
    title: "Setup Discovery",
    description:
      "Browse and filter all scanned setups. Use the sidebar filters to narrow by setup type, sector, confidence, and more.",
  },
  {
    route: "/trade-planner",
    targetSelector: "[data-tour='planner-chart']",
    title: "Interactive Chart",
    description:
      "Drag the colored price lines on the chart to set entry, stop loss, and target visually. The form syncs automatically.",
  },
  {
    route: "/trade-planner",
    targetSelector: "[data-tour='planner-form']",
    title: "Trade Planning Form",
    description:
      "Enter your prices, account size, and risk tolerance. The position sizer calculates the right number of shares and your risk/reward ratio.",
  },
  {
    route: "/portfolio",
    targetSelector: "[data-tour='portfolio-tabs']",
    title: "Portfolio Tracking",
    description:
      "Track all your trade plans here — planned, active, and closed. Switch to Analytics to review your overall performance and win rate.",
  },
];

export default TOUR_STEPS;
