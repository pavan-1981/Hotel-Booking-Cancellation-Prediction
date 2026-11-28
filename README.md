# Hotel Booking Cancellation Prediction — Interactive ML & Revenue Protection Website

A responsive, data-driven web platform built from the **Hotel Booking Cancellation Prediction** project synopsis, Jupyter Notebook (`Hotel_Booking_Cancellation_Prediction_.ipynb`), project audit report, and `hotel_bookings.csv` dataset (119,390 bookings, 32 columns, 2015–2017).

## Project Structure

- `index.html` — Responsive multi-section dashboard, model lab, live risk predictor, and dynamic overbooking engine.
- `styles.css` — Responsive design system (desktop, tablet, and mobile drawer breakpoints).
- `app.js` — Interactive SVG visualizations, threshold tuner, in-browser GBDT + Logistic Regression inference engine, and Poisson-Binomial overbooking optimizer.
- `data/project_data.js` & `data/project_data.json` — Exported real EDA aggregations, dataset audit metrics, held-out test benchmarks, and trained model trees/weights.
- `scripts/train_and_export.py` — End-to-end pure-Python pipeline that reads `hotel_bookings.csv.zip`, fixes target leakage and IQR over-capping, trains 4 classifiers on the 80/20 stratified split (95,512 train / 23,878 test), and exports the web data bundle.

## Running Locally

1. **Direct open**: Open `index.html` in any modern browser.
2. **Local HTTP server (optional)**:
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.

## Re-training & Exporting Data

```bash
python -u scripts/train_and_export.py --data path/to/hotel_bookings.csv.zip
```
