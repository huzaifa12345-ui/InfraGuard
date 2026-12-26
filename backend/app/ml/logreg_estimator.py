"""Scikit-learn compatible L2-regularized Multinomial Logistic Regression (L-BFGS-B).

Used automatically when the host OS blocks sklearn's compiled `_seq_dataset` Cython DLL
(e.g., Windows Application Control), providing the exact same mathematical model and
L-BFGS-B solver as `sklearn.linear_model.LogisticRegression(solver='lbfgs')`.
"""

from __future__ import annotations

import numpy as np
from scipy.optimize import minimize
from scipy.special import softmax
from sklearn.base import BaseEstimator, ClassifierMixin


class SciPyLogisticRegression(BaseEstimator, ClassifierMixin):
    """Multinomial L2-regularized Logistic Regression optimized via SciPy L-BFGS-B."""

    def __init__(self, C: float = 2.0, max_iter: int = 500) -> None:
        self.C = C
        self.max_iter = max_iter
        self.classes_: np.ndarray = np.array([])
        self.coef_: np.ndarray = np.array([])
        self.intercept_: np.ndarray = np.array([])

    def fit(self, X, y):
        X_dense = X.toarray() if hasattr(X, "toarray") else np.asarray(X, dtype=np.float64)
        y_arr = np.asarray(y)
        self.classes_, y_idx = np.unique(y_arr, return_inverse=True)
        n_samples, n_features = X_dense.shape
        n_classes = len(self.classes_)

        Y_onehot = np.zeros((n_samples, n_classes), dtype=np.float64)
        Y_onehot[np.arange(n_samples), y_idx] = 1.0

        alpha = 1.0 / max(float(self.C), 1e-6)
        w0 = np.zeros((n_classes, n_features + 1), dtype=np.float64).ravel()

        def loss_and_grad(params: np.ndarray):
            W_full = params.reshape(n_classes, n_features + 1)
            W = W_full[:, :-1]
            b = W_full[:, -1]
            logits = X_dense @ W.T + b
            probs = softmax(logits, axis=1)

            log_probs = np.log(np.clip(probs, 1e-15, 1.0))
            nll = -np.sum(Y_onehot * log_probs)
            reg = 0.5 * alpha * np.sum(W * W)
            loss = nll + reg

            diff = probs - Y_onehot
            grad_W = diff.T @ X_dense + alpha * W
            grad_b = np.sum(diff, axis=0)
            grad = np.hstack([grad_W, grad_b[:, None]]).ravel()
            return loss, grad

        res = minimize(
            loss_and_grad,
            w0,
            method="L-BFGS-B",
            jac=True,
            options={"maxiter": self.max_iter},
        )
        W_opt = res.x.reshape(n_classes, n_features + 1)
        self.coef_ = W_opt[:, :-1]
        self.intercept_ = W_opt[:, -1]
        return self

    def predict_proba(self, X) -> np.ndarray:
        X_dense = X.toarray() if hasattr(X, "toarray") else np.asarray(X, dtype=np.float64)
        logits = X_dense @ self.coef_.T + self.intercept_
        return softmax(logits, axis=1)

    def predict(self, X) -> np.ndarray:
        probs = self.predict_proba(X)
        return self.classes_[np.argmax(probs, axis=1)]
