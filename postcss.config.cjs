// PostCSS: Tailwind, for ClassMap Library's "My collection" page only (src/collection, from Vetro).
// Tailwind only adds CSS where a file asks for it (@tailwind in src/collection/globals.css), so the
// rest of the site's CSS comes out as it always has.
module.exports = {
  plugins: {
    tailwindcss: { config: './src/collection/tailwind.config.cjs' },
  },
};
