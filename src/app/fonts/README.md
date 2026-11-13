# Bundled typefaces

These are the normal-style variable Latin subsets of the site's existing
Google Fonts families, downloaded from Google Fonts on 2026-11-13.
They include French accented letters and are served locally by `next/font/local`.
Keep their corresponding SIL Open Font License files alongside them.

| File | Source |
| --- | --- |
| antonio-latin.woff2 | https://fonts.gstatic.com/s/antonio/v22/gNMEW3NwSYq_9WD3yHQiFQ.woff2 |
| inter-latin.woff2 | https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2 |
| oswald-latin.woff2 | https://fonts.gstatic.com/s/oswald/v57/TK3iWkUHHAIjg752GT8G.woff2 |
| roboto-mono-latin.woff2 | https://fonts.gstatic.com/s/robotomono/v31/L0x5DF4xlVMF-BfR8bXMIjhLq38.woff2 |

License sources: https://github.com/google/fonts/tree/main/ofl, in the
`antonio`, `inter`, `oswald`, and `robotomono` family directories.

When updating a font, retain a local copy and its license. Do not restore a
build-time network dependency on Google Fonts.
