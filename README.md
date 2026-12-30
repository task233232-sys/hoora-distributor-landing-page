# Hoora wholesale catalogue

Responsive landing page for retailers and distributors. Buyers can browse product photos, jump to a SKU’s margin, compare wholesale prices and MRPs, then select products for one enquiry.

## Preview

The site is plain HTML, CSS and JavaScript. It has no package dependencies. From the project root, run

```sh
python3 -m http.server 8040 --bind 127.0.0.1 --directory site
```

- [Landing page](http://127.0.0.1:8040/index.html)
- [Mobile and desktop layout switcher](http://127.0.0.1:8040/preview.html#mobile)
- [Price list](http://127.0.0.1:8040/index.html#prices)

The static site root is `site/`. Edit `site/catalogue.js` to update products, rates, pack sizes and minimum quantities. The product slider and price list share the same data.

## Offline copy

Run `node design/export.mjs` from the project root to create `Hoora-Wholesale.html`. It embeds the styles, scripts, fonts and images for offline review. Rebuild the file after changes.

## Preview data and forms

Prices, margins, SKUs and minimum orders are examples. Confirm the commercial terms, brand claims and media references before launch. The enquiry and OTP screens simulate verification in the browser. They do not send SMS, store leads or contact a sales team. For a walkthrough, select a product, choose **Enquire now**, use the demo details and enter the code shown in the preview.
