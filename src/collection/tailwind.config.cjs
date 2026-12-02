

module.exports = {
  darkMode: "class",
  content: [
    "./src/collection/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        // ClassMap's colours. The class names still say "vetro" (they're all over Vetro's pages), but
        // "vetro-orange" is now ClassMap's accent: teal on light, aqua on dark (see globals.css).
        vetro: {
          orange: "rgb(var(--cm-accent) / <alpha-value>)",
          orangeBright: "rgb(var(--cm-accent-2) / <alpha-value>)",
          deepRed: "#D94350",
          green: "#2BB673",
          sand: "#FFF8EC",
          gray: "#5E7C7E",
          lightGray: "#9DBFBD",
          darkGray: "#13505B"
        },
        cm: {
          teal: "#0E8A9E",
          coral: "#F25F6B",
          aqua: "#3FE0D0",
          cream: "#FFF8EC",
          ink: "#2B1D1A",
          amber: "#F5B544",
          deep: "#062A31"
        }
      },
      borderRadius: {
        "ios-xs": "8px",
        "ios-sm": "13px",
        "ios-md": "18px",
        "ios-lg": "26px"
      },
      fontFamily: {
        hand: ["Caveat", "cursive"]
      },
      boxShadow: {
        "glass-dock": "0 12px 36px -8px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.12)",
        "ios-card": "0 8px 24px -6px rgba(0, 0, 0, 0.12)",
        "ios-popover": "0 16px 40px -8px rgba(0, 0, 0, 0.22)"
      }
    }
  },
  plugins: []
};


