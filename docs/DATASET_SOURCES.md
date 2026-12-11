# InfraGuard Dataset Sources & Licensing

## 1. Text Classification Dataset (Included)
- **File:** `ml/datasets/text_classification_dataset.csv`
- **Origin:** Original synthetic civic-reporting text corpus authored specifically for this academic project (no private citizen submissions or scraped data).
- **License:** Project academic license (original authored dataset).
- **Class Distribution:** `120` total examples — `40` Road, `40` Drainage, `40` Other / Uncertain.
- **Split:** Stratified 66% train (`79`) / 17% validation (`20`) / 17% test (`21`) with `random_state=42`.

## 2. Licensed Image Classification Datasets (For Local Model Training)
Because copyrighted web scraping is prohibited and large image datasets are excluded from version control, operators training the MobileNetV3-Small image classifier should assemble `ml/datasets/image_relevance/` with the 5 class folders (`Road Damage`, `Drainage Problem`, `Waterlogging`, `No Visible Infrastructure Issue`, `Irrelevant Image`) from verified, appropriately licensed sources:

| Dataset / Resource | Source URL | Typical License | Recommended Class Mapping |
| :--- | :--- | :--- | :--- |
| **RDD2022 (Road Damage Dataset)** | https://github.com/sekilab/RoadDamageDetector | Creative Commons Attribution 4.0 (CC BY 4.0) — verify repository LICENSE before redistribution | `Road Damage` (potholes, longitudinal/transverse/alligator cracks) & `No Visible Infrastructure Issue` (negative road frames) |
| **Open Images Dataset v7** | https://www.openimagesdataset.org/ | Annotations CC BY 4.0; images CC BY 2.0 (verify per-image license) | `Irrelevant Image` (food, animals, indoor scenes, portraits, everyday objects) & `Drainage Problem` / `Waterlogging` subsets |
| **Roboflow Universe (Public Civic Datasets)** | https://universe.roboflow.com/ | Varies per project (CC BY 4.0 / MIT — verify before download) | `Drainage Problem` (blocked drains, broken manhole covers), `Waterlogging` |
| **Kaggle Public Datasets** | https://www.kaggle.com/datasets | Varies per dataset (CC0 / CC BY — verify license tab) | Supplementary `Road Damage`, `Waterlogging`, and `Irrelevant Image` classes |
| **Authorized Original Photographs** | Project team / authorized contributors | Original project license | Local drainage grates, blocked gutters, undamaged neighborhood roads |

### Preprocessing & Leakage Prevention (`ml/image_classifier/dataset.py`)
1. Validates every image with Pillow `Image.verify()` and skips corrupted files.
2. Deduplicates exact images using SHA-256 hashing.
3. Splits train/validation/test using **group-based splitting** (`GroupShuffleSplit` on filename burst/sequence prefix) so near-duplicate frames from the same street never leak across splits.
4. Applies training augmentation (`RandomResizedCrop`, `RandomHorizontalFlip`, `ColorJitter`) and ImageNet normalization (`mean=(0.485, 0.456, 0.406)`, `std=(0.229, 0.224, 0.225)`).
