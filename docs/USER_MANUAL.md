# InfraGuard — Citizen User Manual

## 1. Creating an Account & Signing In
- Visit `/auth/register` to create a free Citizen account (name, email, optional phone, password with 8+ characters including letters and digits).
- Sign in anytime at `/auth/login/citizen`. Use **Forgot Password** (`/auth/forgot-password`) for single-use expiring recovery links.

## 2. Reporting a Road or Drainage Issue (4-Step Photo-First Wizard)
1. Click **Report an Issue** on the homepage or Citizen Dashboard (`/citizen/dashboard`).
2. **Step 1 — Upload Photograph:** Tap **Take Photo** (mobile camera) or **Upload Photo** / drag-and-drop (JPG, PNG, or WebP, max 10 MB). Wait for server-side file security and image relevance checks. If the image model is not installed locally or relevance is uncertain, you may retake the photo or confirm **Manual Administrative Review**.
3. **Step 2 — Describe the Problem:** Choose **Road** (`Pothole`, `Road cracks`, `Damaged road surface`, `Other road hazard`) or **Drainage** (`Blocked drain`, `Overflowing drainage`, `Broken drainage cover`, `Waterlogging`, `Other drainage problem`), enter a short description, and optionally click **Suggest Category from Description** for an editable TF-IDF suggestion.
4. **Step 3 — Select Location:** Click **Use My Current Location** (GPS) or **Select Location Manually** by clicking/dragging the Leaflet map pin, and enter a street address or landmark.
5. **Step 4 — Review & Submit:** Review potential nearby duplicate alerts (you may **Follow Existing**, **Follow & Add Photo Evidence**, or submit a separate report), edit any previous step if needed, and click **Submit Complaint**.

## 3. Tracking, Notifications, PDF & Feedback
- View all your reports and linked complaints at **My Complaints** (`/citizen/complaints`) with search and status/category filters.
- Check live status updates via the top-bar **Notification Bell** (`/notifications`).
- Open any complaint to view its timeline, citizen-visible remarks, approved repair evidence, download a **PDF Summary**, and submit a 1–5 star rating after the complaint is **Resolved**.
- Anyone can look up an anonymized status timeline by reference code at `/track`.
