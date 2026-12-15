# Third-Party Notices & Colorimetry Attributions

**Console Palette** is distributed under the [MIT License](LICENSE) with zero runtime `npm` dependencies. Its build-time and interactive Explorer color-science engine implements the following published, openly usable perceptual colorimetry standards and peer-reviewed academic models:

---

## 1. OKLab & OKLCH Perceptual Color Space
- **Author:** Björn Ottosson (2020)
- **Reference:** [*A perceptual color space for image processing*](https://bottosson.github.io/posts/oklab/)
- **License / Status:** Public Domain / MIT License (explicitly dedicated to the public domain and dual-licensed under the MIT License by Björn Ottosson).
- **Usage in Console Palette:** Palette synthesis, chroma-preserving sRGB gamut mapping, perceptual lightness contrast (`OKLab ΔL = L_bg − L_fg`), and chromaticity polygon visualizations in `scripts/color-science.js` and the interactive Explorer.

## 2. WCAG 2.1 Relative Luminance & Contrast Ratio
- **Publisher:** World Wide Web Consortium (W3C)
- **Reference:** [*Web Content Accessibility Guidelines (WCAG) 2.1*](https://www.w3.org/TR/WCAG21/) — Relative Luminance & Contrast (Minimum) SC 1.4.3
- **License / Status:** W3C Recommendation (open web standard; mathematical formula freely implementable).
- **Usage in Console Palette:** Automated `≥ 4.5:1` AA verification across all 20 foreground/syntax/comment/diagnostic roles, `≥ 3.8:1` active-line legibility checks, and 16-color ANSI terminal contrast gates.

## 3. CIEDE2000 Color-Difference Formula (`ΔE₀₀`)
- **Publisher / Authors:** International Commission on Illumination (CIE); Gaurav Sharma, Wencheng Wu, and Edul N. Dalal (2005)
- **Reference:** *The CIEDE2000 Color-Difference Formula: Implementation Notes, Supplementary Test Data, and Mathematical Observations*, *Color Research & Application*, 30(1), 21–30 (DOI: `10.1002/col.20070`).
- **License / Status:** Published CIE international colorimetric standard and peer-reviewed mathematical specification.
- **Usage in Console Palette:** Intra-theme syntax-role distinctness auditing (`ΔE₀₀ ≥ 8.5`), nearest-neighbor theme similarity (`Console Palette: Pick Similar Theme`), and Classical MDS similarity landscape coordinates.

## 4. Color Vision Deficiency (CVD) Simulation Matrices
- **Authors:** Gustavo M. Machado, Manuel M. Oliveira, and Leandro A. F. Fernandes (2009)
- **Reference:** *A Physiologically-based Model for Simulation of Color Vision Deficiency*, *IEEE Transactions on Visualization and Computer Graphics*, 15(6), 1291–1298 (DOI: `10.1109/TVCG.2009.113`).
- **License / Status:** Published peer-reviewed physiological color-vision transformation matrices (linear RGB 3×3 matrices for severe protanopia, deuteranopia, and tritanopia).
- **Usage in Console Palette:** Automated critical adjacent syntax-role separation auditing and live protanopia / deuteranopia / tritanopia simulation in the interactive Explorer.

---

## Independent Tribute & Trademark Notice

Console Palette is an independent, unofficial tribute to gaming hardware industrial design and color craft. It is **not affiliated with, endorsed by, or sponsored by** Atari, Nintendo, Sega, NEC, SNK, Sony, Microsoft, ASUS, Panic, or Valve. All product and hardware names are used purely for descriptive identification; zero copyrighted console logos, sprites, artwork, or proprietary assets are included in this repository.
