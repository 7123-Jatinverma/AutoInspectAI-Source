# Experiments and viva

## Measured price results · 14 December 2026

All five regressors used 5,540 training rows. The comparison uses the same 1,386 held-out rows. Values are rounded. MSE uses squared rupees, MAE and RMSE use rupees.

| Algorithm | 3-fold CV MAE | Test MAE | Test MSE | Test RMSE | Test R² |
|---|---:|---:|---:|---:|---:|
| Gradient Boosting | 86,313 | 73,426 | 14,718,786,448 | 1,21,321 | 0.9329 |
| Extra Trees | 86,548 | 75,856 | 21,665,185,379 | 1,47,191 | 0.9012 |
| Random Forest | 87,217 | 72,842 | 15,609,215,104 | 1,24,937 | 0.9288 |
| Decision Tree | 1,03,345 | 89,156 | 25,913,520,772 | 1,60,977 | 0.8818 |
| Ridge | 1,30,880 | 1,10,466 | 54,271,450,072 | 2,32,962 | 0.7525 |

Gradient Boosting at depth five had the lowest cross-validation MAE. Its margin over Extra Trees was about ₹235. The experiment does not establish statistical superiority. Random Forest obtained a lower test MAE, but changing the selected model after seeing that value would compromise the held-out comparison. Gradient Boosting also had the lowest test RMSE. Power and vehicle age contributed approximately 62.4% and 24.6% of its impurity-based importance. These are global model associations, not causal contributions to a particular price.

The reproducible source is evaluation/results.json after training. The browser run returned ₹4,57,482 for a 2014 Maruti Swift Dzire VDI, 80,000 km, first owner, diesel, manual, 1,248 cc and 74 bhp. This is a model output, not a verified sale.

## Vision evidence

[Checkpoint author validation](https://huggingface.co/shanexf/car-damage-yolo11m-ft) reports precision 0.877, recall 0.878, mAP50 0.924 and mAP50–95 0.839. These are external figures. Our CPU integration test used a [demo image](https://huggingface.co/Naiscorp/car-damage-detection/blob/main/demo_pictures/input.jpg) without verified annotations. At a 0.35 threshold the original JPEG yielded a scratch proposal (82.6%) and crack proposal (61.7%). Neither constitutes a verified defect. No local precision, recall or mAP estimate was made.

## Verification

- Windows setup rerun with provisioned dependencies and cached weights succeeded. Training and downloads were separately executed. start.bat served the built application with automatic browser launch suppressed.
- Five Python tests passed, including data integrity, invalid vehicle inputs, absent artifacts, oversized and corrupt images, JPEG/PNG/WebP inference, accepted costs, price floor, PDF header and saved history retrieval after clearing drafts.
- The production build succeeded. Headless Edge exercised a real price request and complete photo workflow, deselected a detection, downloaded a PDF, saved and retrieved a record and deleted the test record. Navigation and 390-pixel horizontal overflow checks passed. A simulated network interruption displayed an error. This is not a full accessibility or cross-browser audit.

## Viva questions

**Why use MAE for selection?** Average absolute error has a direct rupee interpretation. RMSE gives disproportionate weight to large mistakes. R² measures variation explained relative to predicting the mean. It is not classification accuracy.

**What is cross-validation?** Each fold serves as validation once while the other folds train the model. It permits comparisons before examining the final test set.

**How can leakage occur?** Target-derived features, replicated listings or preprocessing learned from test examples can inflate apparent generalization. Exact duplicates are removed and fitted preprocessing is confined to training folds. Near-duplicate listings can still exist.

**How do overfitting and underfitting differ?** Overfitting learns sample-specific noise and performs poorly on new cases despite low training error. Underfitting fails to capture important relationships even in training. Compare training and validation errors and vary model complexity.

**Why keep inference local?** Images stay on the machine and no paid API is required. CPU inference can take longer, especially on first use.

**How does detection differ from image classification?** Detection localizes multiple candidate objects and labels them. A whole-image classifier alone cannot provide these coordinates.

**Why can a high-confidence scratch be minor?** Confidence concerns the predicted label and localization. Physical severity depends on factors such as depth and panel material that a single photograph may not reveal.

**Why can duplicate detections remain?** Images from different angles lack a shared coordinate frame. Users review numbered boxes and remove repeated findings before totaling repairs.

**Why is the adjusted value not a second regression?** There is no paired transaction and repair dataset here. The system exposes the repair subtraction, uncertainty range and manual quote override explicitly.
