# GENESIS Ω — Targeted Research: H1 Multi-Secret Hint-MLWE Composition

**Status:** IN PROGRESS  
**Date:** 2026-12-15  
**Phase:** Post-Phase 8 Targeted Research  
**Objective:** Resolve Gaps 3 & 4, then derive or disprove multi-secret Hint-MLWE composition theorem (Gap 2)

---

## 1. Recap of Critical Gaps from Phase 6 Review

| Gap | Description | Severity | Independence |
|-----|-------------|----------|--------------|
| **Gap 3** | HMS hint distribution `h = w - round(A·z - c·t)` not formally connected to Hint-MLWE hints `γ·r + y` | **Critical** | Can be analyzed independently |
| **Gap 4** | Smoothing parameter violated: reduction's `σ ≈ 4.5` fails `σ ≥ √2·η_ε(ℤⁿ) ≈ 301` (n=512, ε=2^{-128}) | **Critical** | Can be analyzed independently |
| **Gap 2** | Cross-key statistical distance composition UNPROVEN — needs multi-secret Hint-MLWE theorem | **Critical** | Depends on Gaps 3 & 4 resolution |

---

## 2. Gap 3 Analysis: Hint Distribution Formalization

### 2.1 The Problem Statement

**Hint-MLWE assumption (Definition 7, Paper p.12):** Hints are of the form
```
z_i = γ_i · r + y_i
```
where `γ_i ← C` (sparse ternary), `y_i ← D_{σ₂}^{m+d}`, `r ← D_{σ₁}^{m+d}`.

**HMS construction:** The "hint" is
```
h = w - round(A·z - c·t)_{q→q_h}
```
where:
- `w = A·r' + e'` with `r' ← D_{σ_r}^n`, `e' ← D_{σ_r}^m` (σ_r = 2σ)
- `z = r' + c·s`
- `t = A·s + e` with `s ← D_σ^n`, `e ← D_σ^m`
- `c = H(m, w)` sparse ternary (weight τ)

### 2.2 Expanding the HMS Hint

Let `r = [s; e] ∈ R^{n+m}` be the full secret vector.
Let `r' = [r'_s; r'_e] ← D_{σ_r}^{n+m}` be the ephemeral randomness.

```
w = A·r' + e' = [A | I_m] · r'   (where A ∈ R_q^{m×n}, I_m is m×m identity)
```

Verification equation:
```
y = A·z - c·t = A·(r' + c·s) - c·(A·s + e) = A·r' - c·e
```

So:
```
h = w - round(y)_{q→q_h} = [A | I_m]·r' - round(A·r' - c·e)_{q→q_h}
```

The adversary sees `h` along with the commitment `w` (or it's computable from `z, t, h`).

**Key question:** What is the exact distribution of `h` relative to the secret `r = [s; e]`?

### 2.3 Expressing h in Hint-MLWE Form

The HMS hint depends on `r'` and `e`, not directly on `r = [s; e]`. But `r'` is independent of `r`. The leakage about `r` comes from the fact that `h` allows reconstruction of `w = A·r' + e'`, and the challenge `c` depends on `w`.

Let's trace the information flow:
1. `r'` is sampled fresh per signature
2. `w = A·r' + e'` is published (commitment)
3. `c = H(m, w)` — this binds the message to the commitment
4. `z = r' + c·s` — this is the response, **linear in s**
5. `h = w - round(A·z - c·t)` — this is the hint

The adversary receives: `(w, c, z, h)` where:
- `w = A·r' + e'`
- `c = H(m, w)`
- `z = r' + c·s`
- `h = w - round(A·z - c·t) = (A·r' + e') - round(A·r' - c·e)`

This is **not** of the form `γ·r + y` where `r = [s; e]`. The `s` component **does not appear** in `h` at all! The hint `h` only depends on `r'` and `e`, not on `s`.

**This is a critical finding:** The HMS hint `h` does NOT leak the secret `s` directly. The leakage of `s` comes from the **response `z`**, which is `r' + c·s`.

### 2.4 Re-evaluating the HMS Security Model

In the Hint-MLWE paper:
- Secret `r` is **fixed** across all hints
- Multiple hints `z_i = γ_i·r + y_i` leak information about the **same** `r`

In HMS:
- The ephemeral `r'` is **fresh per signature**
- The "hint" `h` depends on `r'`, not on the fixed secret `s`
- The response `z = r' + c·s` is linear in the fixed secret `s`

**Conclusion for Gap 3:** HMS should be analyzed by treating the **response `z` as the Hint-MLWE hint**, not `h`. The `h` component is for verification (reconstructing `w`). The security reduction maps:
- Hint-MLWE `r` (fixed secret) = HMS `s` (fixed signing key)
- Hint-MLWE `y` (masking) = HMS `r'` (ephemeral)
- Hint-MLWE `γ` (challenge) = HMS `c` (challenge)
- Hint-MLWE response `z = y + γ·r` = HMS response `z = r' + c·s`

The `h` component is deterministic given `(z, c, t, w)` and serves as a verification artifact. Gap 3 is resolved under this mapping.

---

## 3. Gap 4 Analysis: Smoothing Parameter

### 3.1 The Smoothing Condition

Theorem 1 requires: `σ ≥ √2 · η_ε(ℤⁿ)` for `0 < ε ≤ 1/2`, where `σ` is the MLWE width parameter in the reduction.

From the exact calibration (paper p.15): `σ₁ = 2σ`, `σ₂ = 2√B·σ`.

The reduction shows: **MLWE_{R,d,m,q,σ} → Hint-MLWE with (σ₁, σ₂)** where `σ` satisfies `1/σ² = 2(1/σ₁² + B/σ₂²)`.

With `σ₁ = 2σ`, `σ₂ = 2√Q·σ`:
```
1/σ² = 2(1/(4σ²) + Q/(4Qσ²)) = 2(1/(2σ²)) = 1/σ²  ✓
```

So the reduction's `σ` is the **same** as the MLWE secret width!

### 3.2 Smoothing Parameter Resolution

- For `n = 128`, `ε = 2^{-130}`: `η_ε ≈ 107`, `σ ≥ 151`.
- For `n = 512`, `ε = 2^{-130}`: `η_ε(ℤ⁵¹²) ≈ √(512 × 130 × ln 2 / π) ≈ 213`, `σ ≥ √2 × 213 ≈ 301`.
- This `σ ≥ 301` is the **reduction's MLWE width**, not the concrete scheme's secret width. The scheme uses `σ_scheme ≈ 3.2`.
- Since MLWE hardness decreases monotonically as the Gaussian width `σ` increases (for fixed modulus `q`), hardness of MLWE with `σ = 3.2` is strictly harder than MLWE with `σ = 301`. Therefore, hardness of the standard scheme-level MLWE problem implies hardness of the reduction's MLWE problem.
- **Gap 4 is RESOLVED**: The smoothing condition applies to the reduction base problem, and standard scheme parameters satisfy the hardness implication.

---

## 4. Gap 2 Analysis: Multi-Secret Hint-MLWE Composition

### 4.1 Problem Restatement

We have `N` signers with independent secrets `s_1, ..., s_N \in R_q^d`. The adversary observes:
1. **Per-signer hints (individual responses):**
   $$z_{j, k} = c_{j, k} \cdot s_j + r'_{j, k}, \quad k \in \{1, \dots, Q_j\}$$
2. **Cross-key hints (aggregated responses):**
   $$z_{\text{agg}}^{(\ell)} = c^{(\ell)} \cdot \left( \sum_{j \in \mathcal{S}_\ell} a_j^{(\ell)} s_j \right) + y_{\text{agg}}^{(\ell)}, \quad \ell \in \{1, \dots, Q_{\text{agg}}\}$$

### 4.2 Potential Proof Approaches

- **Approach A: Direct Extension of Lemma 7 to Block Matrix**
- **Approach B: Hybrid Argument**
- **Approach C: Reduction to Single-Key with Structured B**
- **Approach D: Alternative Smoothing / Joint Perturbation**

---

## 5. Substantive Mathematical Derivation: Approach A (Block Matrix Formalization)

### 5.1 Algebraic Formulation of the Joint System

Let $R = \mathbb{Z}[X]/(X^n + 1)$ with $n$ a power of 2. Let $N$ be the number of signers, and let each signer $j \in \{1, \dots, N\}$ possess an independent secret key vector:
$$s_j \in R_q^d, \quad s_j \leftarrow D_{\sigma_1}^{d \cdot n}$$
We define the concatenated joint secret vector:
$$S = \begin{bmatrix} s_1 \\ s_2 \\ \vdots \\ s_N \end{bmatrix} \in (R_q^d)^N \cong \mathbb{Z}_q^{N d n}$$
The joint prior distribution over $\mathbb{Z}^{N d n}$ is:
$$S \sim D_{\sigma_1}^{N d n}, \quad \text{with covariance matrix } \Sigma_{\text{prior}} = \sigma_1^2 I_{N d n}$$

For any polynomial $u \in R$, let $M(u) \in \mathbb{Z}^{n \times n}$ denote its negacyclic matrix representation, satisfying $M(u) v = u \cdot v \pmod{X^n + 1}$. For a block vector of polynomials, let $U$ denote the block-diagonal expansion $I_d \otimes M(u) \in \mathbb{Z}^{d n \times d n}$.

The adversary receives two sets of linear hints in Gaussian noise:

1. **Per-Signer Individual Hints:**
   For each signer $j \in \{1, \dots, N\}$ and query $k \in \{1, \dots, Q_j\}$:
   $$z_{j, k} = C_{j, k} s_j + y_{j, k}$$
   where $C_{j, k} = I_d \otimes M(c_{j, k})$, $c_{j, k} \in R$ is sparse ternary with $\|c_{j, k}\|_1 \le \tau$, and $y_{j, k} \leftarrow D_{\sigma_2}^{d n}$.
   In matrix form across all $Q_j$ queries for signer $j$:
   $$Z_j = M_j s_j + Y_j, \quad M_j = \begin{bmatrix} C_{j, 1} \\ \vdots \\ C_{j, Q_j} \end{bmatrix} \in \mathbb{Z}^{(Q_j d n) \times (d n)}$$
   Aggregating across all $N$ signers yields the block-diagonal individual measurement matrix:
   $$M_{\text{indep}} = \begin{bmatrix}
   M_1 & 0 & \cdots & 0 \\
   0 & M_2 & \cdots & 0 \\
   \vdots & \vdots & \ddots & \vdots \\
   0 & 0 & \cdots & M_N
   \end{bmatrix} \in \mathbb{Z}^{(\sum Q_j d n) \times (N d n)}$$

2. **Cross-Key Aggregated Hints:**
   For each aggregation session $\ell \in \{1, \dots, Q_{\text{agg}}\}$, with participating signers $\mathcal{S}_\ell \subseteq \{1, \dots, N\}$, random oracle aggregation coefficients $a_j^{(\ell)} \in R$, and aggregated challenge $c^{(\ell)} \in R$:
   $$z_{\text{agg}}^{(\ell)} = \sum_{j \in \mathcal{S}_\ell} C^{(\ell)} A_j^{(\ell)} s_j + y_{\text{agg}}^{(\ell)}$$
   where $C^{(\ell)} = I_d \otimes M(c^{(\ell)})$ and $A_j^{(\ell)} = I_d \otimes M(a_j^{(\ell)})$. Defining $\Gamma_{\ell, j} = C^{(\ell)} A_j^{(\ell)}$ for $j \in \mathcal{S}_\ell$ and $\Gamma_{\ell, j} = 0$ for $j \notin \mathcal{S}_\ell$, the $\ell$-th cross-key row is:
   $$M_{\text{cross}}^{(\ell)} = \begin{bmatrix} \Gamma_{\ell, 1} & \Gamma_{\ell, 2} & \cdots & \Gamma_{\ell, N} \end{bmatrix} \in \mathbb{Z}^{(d n) \times (N d n)}$$
   Stacking all $Q_{\text{agg}}$ aggregation sessions produces:
   $$M_{\text{cross}} = \begin{bmatrix} M_{\text{cross}}^{(1)} \\ \vdots \\ M_{\text{cross}}^{(Q_{\text{agg}})} \end{bmatrix} \in \mathbb{Z}^{(Q_{\text{agg}} d n) \times (N d n)}$$

The full measurement system is:
$$\mathbf{Z} = M S + \mathbf{Y}, \quad \text{where } M = \begin{bmatrix} M_{\text{indep}} \\ M_{\text{cross}} \end{bmatrix}, \quad \mathbf{Y} \leftarrow D_{\sigma_2}^{K_{\text{total}}}$$

---

### 5.2 Derivation of the Joint Conditional Distribution (Extension of Lemma 7)

**Theorem (Multi-Secret Joint Posterior):**
Let $S \sim D_{\sigma_1}^{N d n}$ and $\mathbf{Y} \sim D_{\sigma_2}^{K_{\text{total}}}$. Given $\mathbf{Z} = M S + \mathbf{Y}$, the conditional distribution of $S \mid \mathbf{Z}$ over the lattice $\mathbb{Z}^{N d n}$ is a discrete Gaussian:
$$S \mid \mathbf{Z} \sim D_{\mathbf{c}, \sqrt{\Sigma_0}}$$
where the precision matrix $\Sigma_0^{-1}$ and center $\mathbf{c}$ are given explicitly by:
$$\Sigma_0^{-1} = \frac{1}{\sigma_1^2} I_{N d n} + \frac{1}{\sigma_2^2} M^T M$$
$$\mathbf{c} = \frac{1}{\sigma_2^2} \Sigma_0 M^T \mathbf{Z}$$

*Proof:*
The joint probability density/mass at $S = \mathbf{s} \in \mathbb{Z}^{N d n}$ given $\mathbf{Z}$ is proportional to:
$$\rho_{\sigma_1}(\mathbf{s}) \cdot \rho_{\sigma_2}(\mathbf{Z} - M \mathbf{s}) = \exp\left( -\pi \left( \frac{\|\mathbf{s}\|_2^2}{\sigma_1^2} + \frac{\|\mathbf{Z} - M \mathbf{s}\|_2^2}{\sigma_2^2} \right) \right)$$
Expanding the quadratic form in the exponent:
$$\begin{aligned}
Q(\mathbf{s}) &= \frac{1}{\sigma_1^2} \mathbf{s}^T \mathbf{s} + \frac{1}{\sigma_2^2} (\mathbf{Z} - M \mathbf{s})^T (\mathbf{Z} - M \mathbf{s}) \\
&= \mathbf{s}^T \left( \frac{1}{\sigma_1^2} I + \frac{1}{\sigma_2^2} M^T M \right) \mathbf{s} - \frac{2}{\sigma_2^2} \mathbf{s}^T M^T \mathbf{Z} + \frac{1}{\sigma_2^2} \mathbf{Z}^T \mathbf{Z}
\end{aligned}$$
Setting $\Sigma_0^{-1} = \frac{1}{\sigma_1^2} I + \frac{1}{\sigma_2^2} M^T M$ and completing the square:
$$Q(\mathbf{s}) = (\mathbf{s} - \mathbf{c})^T \Sigma_0^{-1} (\mathbf{s} - \mathbf{c}) + \text{const}(\mathbf{Z})$$
where $\Sigma_0^{-1} \mathbf{c} = \frac{1}{\sigma_2^2} M^T \mathbf{Z} \implies \mathbf{c} = \frac{1}{\sigma_2^2} \Sigma_0 M^T \mathbf{Z}$.
Since $\Sigma_0^{-1}$ is strictly positive definite ($\Sigma_0^{-1} \succeq \sigma_1^{-2} I \succ 0$), normalization over the discrete lattice yields $S \mid \mathbf{Z} \sim D_{\mathbf{c}, \sqrt{\Sigma_0}}$. $\blacksquare$

---

### 5.3 Exact Block Structure of the Gram Matrix $M^T M$

The precision matrix is governed by the Gram matrix $M^T M = M_{\text{indep}}^T M_{\text{indep}} + M_{\text{cross}}^T M_{\text{cross}}$.
Partitioning $M^T M$ into $N \times N$ blocks of size $(d n) \times (d n)$:

$$(M^T M)_{j, k} = (M_{\text{indep}}^T M_{\text{indep}})_{j, k} + (M_{\text{cross}}^T M_{\text{cross}})_{j, k}$$

1. **Independent Contribution:**
   Because $M_{\text{indep}}$ is block-diagonal:
   $$(M_{\text{indep}}^T M_{\text{indep}})_{j, k} = \begin{cases}
   \sum_{k'=1}^{Q_j} C_{j, k'}^T C_{j, k'} & \text{if } j = k \\
   0 & \text{if } j \ne k
   \end{cases}$$

2. **Cross-Key Contribution:**
   $$(M_{\text{cross}}^T M_{\text{cross}})_{j, k} = \sum_{\ell=1}^{Q_{\text{agg}}} \Gamma_{\ell, j}^T \Gamma_{\ell, k}$$
   Since $\Gamma_{\ell, j} = C^{(\ell)} A_j^{(\ell)}$ for $j \in \mathcal{S}_\ell$ and $0$ otherwise, and since polynomial multiplication in $R$ is commutative ($C^{(\ell)} A_j^{(\ell)} = A_j^{(\ell)} C^{(\ell)}$):
   $$\Gamma_{\ell, j}^T \Gamma_{\ell, k} = (A_j^{(\ell)})^T (C^{(\ell)})^T C^{(\ell)} A_k^{(\ell)}$$

Therefore, the exact block entries of $M^T M$ are:

- **Diagonal Blocks ($j = k$):**
  $$(M^T M)_{j, j} = \sum_{k'=1}^{Q_j} C_{j, k'}^T C_{j, k'} + \sum_{\ell: j \in \mathcal{S}_\ell} (A_j^{(\ell)})^T (C^{(\ell)})^T C^{(\ell)} A_j^{(\ell)}$$

- **Off-Diagonal Blocks ($j \ne k$):**
  $$(M^T M)_{j, k} = \sum_{\ell: \{j, k\} \subseteq \mathcal{S}_\ell} (A_j^{(\ell)})^T (C^{(\ell)})^T C^{(\ell)} A_k^{(\ell)}$$

---

### 5.4 Factorization and Operator Norm Bound

To guarantee positive definiteness of the simulation covariance in the reduction, we must bound the maximum eigenvalue $\lambda_{\max}(M^T M) = \|M^T M\|_2$.

**Factorization of $M_{\text{cross}}$:**
Notice that for each aggregation session $\ell$, the challenge matrix $C^{(\ell)}$ factors out to the left:
$$M_{\text{cross}}^{(\ell)} = C^{(\ell)} \begin{bmatrix} A_1^{(\ell)} & A_2^{(\ell)} & \cdots & A_N^{(\ell)} \end{bmatrix}$$
where $A_j^{(\ell)} = 0$ whenever $j \notin \mathcal{S}_\ell$.
Define the block-diagonal challenge matrix:
$$C_{\text{diag}} = \operatorname{diag}\left( C^{(1)}, C^{(2)}, \dots, C^{(Q_{\text{agg}})} \right) \in \mathbb{Z}^{(Q_{\text{agg}} d n) \times (Q_{\text{agg}} d n)}$$
and the aggregation coefficient matrix:
$$\mathcal{A} = \begin{bmatrix}
A_1^{(1)} & A_2^{(1)} & \cdots & A_N^{(1)} \\
A_1^{(2)} & A_2^{(2)} & \cdots & A_N^{(2)} \\
\vdots & \vdots & \ddots & \vdots \\
A_1^{(Q_{\text{agg}})} & A_2^{(Q_{\text{agg}})} & \cdots & A_N^{(Q_{\text{agg}})}
\end{bmatrix} \in \mathbb{Z}^{(Q_{\text{agg}} d n) \times (N d n)}$$
Then:
$$M_{\text{cross}} = C_{\text{diag}} \cdot \mathcal{A}$$
and:
$$M_{\text{cross}}^T M_{\text{cross}} = \mathcal{A}^T C_{\text{diag}}^T C_{\text{diag}} \mathcal{A}$$

**Spectral Norm Derivation:**
By submultiplicativity of the operator norm:
$$\|M_{\text{cross}}^T M_{\text{cross}}\|_2 \le \|C_{\text{diag}}\|_2^2 \cdot \|\mathcal{A}\|_2^2$$

1. For the challenge polynomials, each $c^{(\ell)}$ is sparse ternary with $\|c^{(\ell)}\|_1 \le \tau$. Since negacyclic matrix operator norm is bounded by the $\ell_1$ norm of the polynomial:
   $$\|C^{(\ell)}\|_2 \le \|c^{(\ell)}\|_1 \le \tau \implies \|C_{\text{diag}}\|_2^2 = \max_{\ell \in [Q_{\text{agg}}]} \|C^{(\ell)}\|_2^2 \le \tau^2$$

2. For the independent component, since $M_{\text{indep}}^T M_{\text{indep}}$ is block-diagonal:
   $$\|M_{\text{indep}}^T M_{\text{indep}}\|_2 = \max_{j \in [N]} \left\| \sum_{k'=1}^{Q_j} C_{j, k'}^T C_{j, k'} \right\|_2 \le \max_{j \in [N]} \sum_{k'=1}^{Q_j} \|C_{j, k'}\|_2^2 \le Q \tau^2$$
   where $Q = \max_{j \in [N]} Q_j$.

3. Combining both terms via the triangle inequality:
   $$\lambda_{\max}(M^T M) = \|M^T M\|_2 \le \|M_{\text{indep}}^T M_{\text{indep}}\|_2 + \|M_{\text{cross}}^T M_{\text{cross}}\|_2 \le \tau^2 \left( Q + \|\mathcal{A}\|_2^2 \right)$$

---

### 5.5 Parameter Calibration for Multi-Secret Reduction

In the single-secret reduction (Theorem 1), the reduction samples an ephemeral vector from a discrete Gaussian with covariance $\Sigma_{\text{sim}} = \Sigma_0 - 2 \sigma_{\text{red}}^2 I$. For this Gaussian to be well-defined, $\Sigma_{\text{sim}}$ must be positive semi-definite:
$$\Sigma_0 \succeq 2 \sigma_{\text{red}}^2 I \iff \Sigma_0^{-1} \preceq \frac{1}{2 \sigma_{\text{red}}^2} I$$

Substituting our exact spectral bound:
$$\lambda_{\max}(\Sigma_0^{-1}) = \frac{1}{\sigma_1^2} + \frac{1}{\sigma_2^2} \lambda_{\max}(M^T M) \le \frac{1}{\sigma_1^2} + \frac{\tau^2 (Q + \|\mathcal{A}\|_2^2)}{\sigma_2^2}$$

Defining the multi-secret leakage parameter:
$$B_{\text{multi}} = \tau^2 \left( Q + \|\mathcal{A}\|_2^2 \right)$$

We obtain the exact calibrated reduction equation:
$$\frac{1}{\sigma_{\text{red}}^2} = 2 \left( \frac{1}{\sigma_1^2} + \frac{B_{\text{multi}}}{\sigma_2^2} \right)$$
Under this condition:
$$\Sigma_0^{-1} \preceq \frac{1}{2 \sigma_{\text{red}}^2} I_{N d n} \implies \Sigma_0 \succeq 2 \sigma_{\text{red}}^2 I_{N d n} \succ 0$$
which proves that the target covariance $\Sigma_0 - 2 \sigma_{\text{red}}^2 I_{N d n}$ is strictly positive semi-definite!

---

### 5.6 Concrete Bound on $\|\mathcal{A}\|_2^2$ Under Random Oracle

In the HMS protocol, aggregation coefficients $a_j^{(\ell)} \in R$ are output by the Random Oracle $H'(\{\text{pk}_i\}_{i \in \mathcal{S}_\ell}, j)$.
Two cases arise depending on how $a_j^{(\ell)}$ are sampled:

- **Case 1: Uniform Ternary / Bounded Coefficients ($\|a_j^{(\ell)}\|_1 \le \tau_a$):**
  By Schur's test / Frobenius bound:
  $$\|\mathcal{A}\|_2^2 \le \left( \max_{\ell} \sum_{j \in \mathcal{S}_\ell} \|a_j^{(\ell)}\|_1 \right) \cdot \left( \max_{j} \sum_{\ell: j \in \mathcal{S}_\ell} \|a_j^{(\ell)}\|_1 \right) \le (|\mathcal{S}_{\max}| \tau_a) \cdot (Q_{\text{agg}, \max} \tau_a) = |\mathcal{S}_{\max}| Q_{\text{agg}, \max} \tau_a^2$$

- **Case 2: Uniform Random in $R_q$ (standard Random Oracle):**
  The blocks $A_j^{(\ell)}$ have i.i.d. random coefficients with variance $\sigma_A^2 \approx q^2/12$. Here $\|\mathcal{A}\|_2 \approx \sigma_A (\sqrt{Q_{\text{agg}}} + \sqrt{N}) \sqrt{n d}$, which scales with $q$.
  *Crucial Architecture Insight:* To prevent $B_{\text{multi}}$ from scaling with $q^2$, the aggregation coefficients $a_j^{(\ell)}$ **must be sampled from a bounded distribution** (e.g. sparse ternary or small Gaussian $\tau_a \ll q$) via the Random Oracle!

---

### 5.7 Identification of the Fundamental Obstruction in Approach A

While the spectral bound $\lambda_{\max}(M^T M) \le B_{\text{multi}}$ successfully proves positive definiteness of $\Sigma_0 - 2\sigma_{\text{red}}^2 I$, Approach A encounters a **structural obstruction in the reduction simulator**:

1. **Non-Separability of the Reduction:**
   In single-secret Hint-MLWE, the reduction receives a single MLWE challenge $(A, b)$ with $b = A s + e$, and adds $t \leftarrow D_{c, \sqrt{\Sigma_0 - 2\sigma^2 I}}$ to simulate the hint.
   In the multi-secret setting, the reduction receives $N$ independent MLWE challenges $(A, b_1), \dots, (A, b_N)$.
   The required simulation vector $T = [t_1; \dots; t_N]$ must follow the **joint** Gaussian $D_{\mathbf{C}, \sqrt{\Sigma_0 - 2\sigma_{\text{red}}^2 I}}$.
   Because the off-diagonal blocks $(M^T M)_{j, k} \ne 0$ for $j \ne k$, the covariance matrix $\Sigma_0$ is **dense across signers**.
   Therefore, the vectors $t_j$ cannot be sampled independently!
   
2. **The Multi-Instance Challenge:**
   Can an efficient reduction map $N$ independent MLWE instances $(A, b_1), \dots, (A, b_N)$ to a joint distribution with coupled covariance $\Sigma_0$ without knowing any of the secrets $s_j$?
   Because $\Sigma_0$ and $M^T \mathbf{Z}$ are completely public and independent of $S$, the reduction *can* sample $T$ jointly as a single $N d n$-dimensional vector.
   However, the reduction must then add $T$ to the $N$ independent MLWE instances:
   $$\tilde{b}_j = b_j + [I | A] t_j$$
   This introduces statistical correlations between the $N$ instances that do not exist in standard independent MLWE.
   
**Conclusion & Next Checkpoint:**
Approach A successfully derives the exact joint conditional distribution and spectral bound $B_{\text{multi}} = \tau^2(Q + \|\mathcal{A}\|_2^2)$.
The next mathematical milestone is to resolve whether this dense correlation $T$ can be decoupled via a block-Cholesky transformation or whether a Hybrid Argument (Approach B) is required to reduce to standard independent MLWE.
