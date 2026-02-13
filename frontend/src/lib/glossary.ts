export interface GlossaryEntry {
  title: string;
  description: string;
}

const glossary: Record<string, GlossaryEntry> = {
  rr_ratio: {
    title: "Risk/Reward Ratio",
    description:
      "Potential profit vs potential loss. A 2:1 ratio means you gain $2 for every $1 risked. Higher is better — most pros look for at least 2:1.",
  },
  confidence_score: {
    title: "Confidence Score",
    description:
      "A 0–100 score measuring how strongly a setup matches historically winning patterns. Above 70 is considered strong.",
  },
  stop_loss: {
    title: "Stop Loss",
    description:
      "The exit price for a losing trade to limit your downside. Place it below support so normal volatility doesn't trigger it.",
  },
  entry_price: {
    title: "Entry Price",
    description:
      "The price you plan to buy at, ideally near a support level. A good entry improves your risk/reward ratio.",
  },
  target_price: {
    title: "Target Price",
    description:
      "Your profit-taking price, usually placed at a resistance level. This is where you plan to sell for a gain.",
  },
  position_sizing: {
    title: "Position Sizing",
    description:
      "How many shares to buy based on your account size and risk tolerance. Proper sizing protects your capital from any single loss.",
  },
  risk_per_trade: {
    title: "Risk per Trade",
    description:
      "The percentage of your account you risk on a single trade. Professional traders typically risk 1–2% per trade to survive losing streaks.",
  },
  account_size: {
    title: "Account Size",
    description:
      "Your total trading capital. Used together with risk percent to calculate how many shares you can buy.",
  },
  ema_9: {
    title: "EMA 9",
    description:
      "A short-term exponential moving average that weights recent prices more heavily. Often used for quick trend signals and pullback entries.",
  },
  ema_20: {
    title: "EMA 20",
    description:
      "A medium-term trend indicator commonly used as dynamic support or resistance. Price above EMA 20 suggests short-term strength.",
  },
  ema_50: {
    title: "EMA 50",
    description:
      "A longer-term trend indicator. Price trading above the 50 EMA generally signals an uptrend; below signals a downtrend.",
  },
  catalyst: {
    title: "Catalyst",
    description:
      "An upcoming event (earnings, FDA decision, dividend, etc.) that could move a stock's price significantly. Important for timing trades.",
  },
  setup_type_pullback_ma: {
    title: "Pullback to Moving Average",
    description:
      "A setup where price pulls back to a rising moving average (like the 20 EMA) and bounces — a classic trend-continuation entry.",
  },
  setup_type_breakout: {
    title: "Breakout",
    description:
      "A setup where price breaks above a resistance level with increased volume, signaling potential for further upside.",
  },
  setup_type_mean_reversion: {
    title: "Mean Reversion",
    description:
      "A setup betting that an over-extended price will return toward its average. Typically used on stocks that are oversold.",
  },
  setup_type_bullish_engulfing: {
    title: "Bullish Engulfing",
    description:
      "A two-candle reversal pattern where a large green candle fully engulfs the prior red candle, signaling buying pressure.",
  },
};

export default glossary;
