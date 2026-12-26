# InfraGuard — Citizen User Guide

This guide explains how citizens use InfraGuard to report road damage or drainage problems and track repairs from start to finish.

## Citizen Workflow

```mermaid
flowchart LR
    A["Register / Log In"] --> B["Click 'Report an Issue'"]
    B --> C["Step 1: Select Category & Issue Type"]
    C --> D["Step 2: Describe Problem"]
    D --> E["Step 3: Pick GPS / Map / Address"]
    E --> F["Step 4: Upload Clear Photos"]
    F --> G["Step 5: Duplicate Check & Submit"]
    G -->|Duplicate Found| H["View & Track Existing Complaint"]
    G -->|New Issue| I["Receive Unique ID (IG-2026-XXXXX)"]
    I --> J["Track Status, Notifications & Download PDF"]
```

## Step-by-Step Instructions

### 1. Create a Citizen Account
1. Open the InfraGuard website and click **Login → Citizen Registration** (or visit `/register`).
2. Enter your **Full Name**, **Email**, **Phone Number**, **Password**, and **Confirm Password**.
3. Click **Create Citizen Account** and sign in.

### 2. Report an Infrastructure Issue (5-Step Wizard)
From the Citizen Dashboard, click **Report an Issue**:
1. **Select Category**: Choose **Road Repair** (pothole, broken road, cracks, etc.), **Drainage** (blocked drain, waterlogging, overflowing drain, broken cover), or **Other**.
2. **Describe the Issue**: Add a clear title and detailed description of the problem.
3. **Select Location**:
   - Click **Use My Current Location** (browser asks for GPS permission), OR
   - Click/drag the marker on the interactive **OpenStreetMap** map, OR
   - Type the street address manually.
4. **Upload Photos**: Drag and drop or browse JPEG, PNG, or WEBP photos (up to 10 MB each) clearly showing the issue.
5. **Review & Submit**: Confirm your details. InfraGuard checks for duplicates automatically:
   - If a similar complaint already exists nearby, you will see its existing Complaint ID and a direct tracking link.
   - Otherwise, your complaint is created and assigned a unique ID (e.g., `IG-2026-00001`).

### 3. Track Complaints & Download PDFs
- Go to **My Complaints** to search, filter by status/category, and open any complaint to see its timeline, map, public remarks, and approved after-repair evidence.
- Click **Download PDF** on your complaint detail page to save an official summary.
- You (or anyone with a Complaint ID) can also track public progress without logging in via **Track Complaint** (`/track`).

### 4. Notifications & Profile
- Open **Notifications** to view real-time status alerts and mark them as read.
- Open **Profile** to update your name, phone number, or password, or to log out safely.
