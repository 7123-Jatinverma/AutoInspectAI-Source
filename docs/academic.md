# AutoInspect AI · research notes

## Abstract

A local decision-support application combines tabular regression with object detection for Indian used cars. It estimates a historical listing price, identifies visible defects in user photographs and translates reviewed findings into an adjustable repair budget. Separate valuation and repair stages make the calculation auditable. A local database and PDF export preserve evidence for follow-up. Five regressors are compared using identical training partitions. The visual component uses pretrained weights and is tested for integration only.

## Problem and objectives

A seller can enter a vehicle's age and usage, but listing data rarely links photographs, measured defect severity, invoices and final sale prices for the same car. Consequently a joint damage-aware price model cannot be justified with this dataset. The objectives are to measure baseline price error, locate candidate damage, let a reviewer resolve duplicate views, explain each cost assumption, and provide an inspectable report on a CPU laptop.

## Related work

- [Breiman, Random Forests, 2001](https://doi.org/10.1023/A:1010933404324) motivates averaging diverse decision trees to reduce prediction variance.
- [Geurts, Ernst and Wehenkel, Extremely randomized trees, 2006](https://doi.org/10.1007/s10994-006-6226-1) motivates testing randomized split thresholds alongside conventional forests.
- [Friedman, Greedy function approximation, 2001](https://doi.org/10.1214/aos/1013203451) describes stagewise optimization underlying gradient boosting.
- [Redmon et al., You Only Look Once, CVPR 2016](https://arxiv.org/abs/1506.02640) introduced framing object localization and classification as a single detection problem. This project uses a later Ultralytics architecture.
- [Wang et al., CarDD, IEEE T-ITS 2023](https://cardd-ustc.github.io/) provides a domain-specific benchmark for damage categories. The [selected model card](https://huggingface.co/shanexf/car-damage-yolo11m-ft) describes fine-tuning with additional negative examples.

## System architecture

```mermaid
flowchart LR
    U[React browser] -->|JSON or multipart| A[FastAPI]
    A --> R[Saved scikit-learn pipeline]
    A --> V[YOLO11m CPU and Pillow]
    A --> C[Review and cost rules]
    C --> J[Repair JSON]
    A --> S[(SQLite)]
    A --> P[ReportLab]
    P --> U
    K[Kaggle ZIP] --> T[Offline training]
    T --> R
    T --> M[Clean rows and results]
    M --> A
```

## Data flow

```mermaid
flowchart TD
    D[Vehicle fields] --> B[Predict baseline]
    F[Vehicle photos] --> Q[Check format and size]
    Q --> Y[Boxes and confidence]
    Y --> H[Remove false and duplicate findings]
    H --> E[Severity and segment rates]
    W[Optional workshop quote] --> E
    B --> X[Subtract costs and clamp at zero]
    E --> X
    X --> Z[Review draft]
    Z --> PDF[Download report]
    Z --> DB[Save inspection locally]
```

## Dataset and methodology

[Vehicle dataset](https://www.kaggle.com/datasets/nehalbirla/vehicle-dataset-from-cardekho) v3 was chosen for the combination of record count, ownership, transmission, engine and power. The alternate Used Car Information Dataset.csv examined contained 1,725 rows. Collection dates and representativeness are uncertain. The baseline should be interpreted in the source's historical price context.

1. Verify the archive digest, expected member, schema and 8,128 rows. Measure null counts. Remove exact duplicate records, split names into first token and remaining variant and parse unit prefixes. Multiword manufacturers such as Land Rover appear as a first-token label and a longer variant.
2. Require positive INR prices, nonnegative kilometres and years in 1900–2020. Drop duplicates again on retained fields including target. The resulting 6,926 records include 208 missing engine values and 206 missing power values after parsing. Location is absent. Mileage has mixed units and is omitted. The dashboard flags observations beyond 1.5 IQR from either quartile for review. High-value luxury cars are retained. No test-derived outlier threshold influences training.
3. Feature engineering uses age = 2020 − year and annual usage = kilometres / (age + 1). The extra year avoids a zero divisor. Reference year 2020 is the latest manufacturing year in this snapshot. Stateless arithmetic is shared with inference.
4. Split randomly with seed 42. Hold 1,386 examples aside. Fit median imputation, standard scaling and one-hot encoding inside each training fold. Categorical levels with fewer than five occurrences are pooled and unknown levels ignored. Never fit the transformations on the holdout.
5. Supervised regression maps labelled examples to a continuous target. Ridge uses a quadratic coefficient penalty (alpha 1 or 10). A decision tree partitions feature space and predicts local means (depth 10 or unlimited). Random Forest averages 60 bootstrapped trees. Extra Trees averages 60 trees with randomized thresholds. Both try minimum leaf sizes 1 and 2. Gradient Boosting adds shallow trees to correct loss gradients (depth 3 or 5).
6. Three shuffled folds estimate validation MAE on the training partition. Choose each configuration and then the winner by this score. Refit on all training examples, clip negative predictions to zero, and calculate held-out metrics. The saved pipeline includes preprocessing. The test set plays no role in choosing the winner. Fit quality on randomly split historical rows cannot demonstrate future generalization.

## Computer vision

A convolutional neural network (CNN) learns local feature patterns through shared filters. A YOLO detector predicts object categories and bounding boxes in a forward pass. Transfer learning adapts pretrained weights using labelled domain examples. The checkpoint author fine-tuned YOLO11m using labelled CarDD images and Carparts-Seg negatives. This application performs inference only.

Pillow checks format, applies EXIF orientation and preserves aspect ratio while fitting a 1,280-pixel square. Ultralytics uses a 640-pixel inference size, CPU device, adjustable confidence and a maximum of 40 detections per photo. Coordinates refer to the normalized image. Low resolution or low luminance variation triggers a quality hint. A close-up may omit the rest of the car. Vehicle presence is not checked. An unseen user image can be processed without training, although overlap with the original training corpus is unknown.

Intersection over Union (IoU) equals intersection area divided by union area. At a selected IoU threshold each ground-truth object can match one prediction of the correct class. Precision is TP/(TP+FP), recall is TP/(TP+FN). Average precision summarizes the precision-recall curve for one class. Mean average precision (mAP) averages classes. mAP50 uses IoU 0.50 and mAP50–95 averages thresholds from 0.50 to 0.95 at increments of 0.05. These metrics require labelled ground truth.

## Repair assumptions

Boxes occupying up to 3.5% of the image default to minor. Above 3.5% through 15% is moderate. Larger boxes, broken lamps, shattered glass and flat tyres are severe. Framing can change the estimate. Confidence is separate. Each accepted item uses the corresponding JSON range multiplied by 0.85, 1 or 1.6 for Economy, Standard or Premium. A workshop quote replaces both total bounds.

For baseline B and repair interval [L,H], adjusted bounds are [max(0,B−H), max(0,B−L)]. The central estimate subtracts the rounded repair midpoint and clips at zero. Percentage loss is relative to positive B. If B is zero, the app displays zero reduction. Baseline listings may already include defects. This subtraction is a scenario calculation, not a market-trained discount or insurance assessment.

## Future scope

Collect recent consented Indian listings with region, inspection notes, invoices and verified transactions. Validate on later dates and unseen vehicle groups. Evaluate the detector on independently annotated local photographs, including clean vehicles, low light and varied angles. Measure inter-reviewer agreement and calibrate cost bands against dated invoices. Add duplicate-view matching only after testing against human judgements.
