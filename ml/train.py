import json
from datetime import date
from pathlib import Path
from zipfile import ZipFile
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split, KFold, GridSearchCV
from sklearn.linear_model import Ridge
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import (
    RandomForestRegressor,
    ExtraTreesRegressor,
    GradientBoostingRegressor,
)
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from scripts.assets import asset


def features(d):
    return d.assign(age=2020 - d.year, annual=d.km / (2021 - d.year))


def clean():
    with ZipFile(asset("data")) as z:
        d = pd.read_csv(z.open("Car details v3.csv"))
    required = {
        "name",
        "year",
        "km_driven",
        "fuel",
        "transmission",
        "owner",
        "engine",
        "max_power",
        "selling_price",
    }
    if len(d) != 8128 or not required.issubset(d.columns):
        raise ValueError("Unexpected CarDekho v3 record count or schema")
    missing = d.isna().sum().to_dict()
    d = d.drop_duplicates().rename(
        columns={"selling_price": "price", "km_driven": "km"}
    )
    d[["brand", "model"]] = d.name.str.split(" ", n=1, expand=True)
    for col in ["year", "km", "price", "engine", "max_power"]:
        d[col] = pd.to_numeric(d[col].astype(str).str.split().str[0], errors="coerce")
    d = d.query("price>0 and km>=0 and 1900<=year<=2020")
    return d[
        [
            "brand",
            "model",
            "year",
            "km",
            "fuel",
            "transmission",
            "owner",
            "engine",
            "max_power",
            "price",
        ]
    ].drop_duplicates(), missing


def train():
    for path in ["models", "evaluation", "data"]:
        Path(path).mkdir(exist_ok=True)
    d, missing = clean()
    d.to_csv("data/listings.csv", index=False)
    cats = ["brand", "model", "fuel", "transmission", "owner"]
    nums = ["age", "annual", "km", "engine", "max_power"]
    X, T, y, t = train_test_split(
        features(d.drop(columns="price")), d.price, test_size=0.2, random_state=42
    )
    prep = ColumnTransformer(
        [
            (
                "num",
                make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),
                nums,
            ),
            ("cat", OneHotEncoder(handle_unknown="ignore", min_frequency=5), cats),
        ]
    )
    candidates = [
        ("Ridge", Ridge(solver="lsqr"), "alpha", [1, 10]),
        (
            "Decision Tree",
            DecisionTreeRegressor(random_state=42),
            "max_depth",
            [10, None],
        ),
        (
            "Random Forest",
            RandomForestRegressor(n_estimators=60, random_state=42, n_jobs=1),
            "min_samples_leaf",
            [1, 2],
        ),
        (
            "Extra Trees",
            ExtraTreesRegressor(n_estimators=60, random_state=42, n_jobs=1),
            "min_samples_leaf",
            [1, 2],
        ),
        (
            "Gradient Boosting",
            GradientBoostingRegressor(random_state=42),
            "max_depth",
            [3, 5],
        ),
    ]
    results = []
    fitted = {}
    for name, reg, param, values in candidates:
        pipe = make_pipeline(prep, reg)
        search = GridSearchCV(
            pipe,
            {pipe.steps[-1][0] + "__" + param: values},
            cv=KFold(3, shuffle=True, random_state=42),
            scoring="neg_mean_absolute_error",
        )
        search.fit(X, y)
        results.append(
            dict(name=name, cv=-search.best_score_, params=search.best_params_)
        )
        fitted[name] = search.best_estimator_
        print(results[-1], flush=True)
    results.sort(key=lambda r: r["cv"])
    best = results[0]["name"]
    for r in results:
        pred = fitted[r["name"]].predict(T).clip(0)
        mse = mean_squared_error(t, pred)
        r.update(
            mae=mean_absolute_error(t, pred),
            mse=mse,
            rmse=np.sqrt(mse),
            r2=r2_score(t, pred),
        )
    model = fitted[best]
    joblib.dump(model, "models/price.joblib", compress=3)
    imp = {}
    if hasattr(model[-1], "feature_importances_"):
        for key, val in zip(
            model[0].get_feature_names_out(), model[-1].feature_importances_
        ):
            field = key.split("__")[1]
            field = next((c for c in cats if field.startswith(c + "_")), field)
            imp[field] = imp.get(field, 0) + val
    out = dict(
        results=results,
        best=best,
        importance=imp,
        missing=missing,
        train=len(y),
        test=len(t),
        date=str(date.today()),
        features=cats + nums,
        seed=42,
        folds=3,
        pairs=list(zip(t, model.predict(T).clip(0))),
        brands={b: sorted(g.model.unique()) for b, g in d.groupby("brand")},
    )
    Path("evaluation/results.json").write_text(json.dumps(out, default=float))
    print(len(d), results[0])


if __name__ == "__main__":
    train()
