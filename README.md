# Numerical Analogy on Images

A browser-only demonstration of an analogy-solving VAE. Draw A, B and C, enter a
power and generate the fourth image. A separate calculator finds the power of
A : B :: C : D from four nonnegative numbers.

## Run locally

Use Python 3 (no packages needed):

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open http://localhost:8765. On Windows, double-click `Start_Demo.cmd`.
Model files need HTTP, so opening `index.html` directly as a file will not work.
The server serves static files only. Handwriting and inference stay in the browser.

## Use

On the Images page, use the power calculator or enter a power directly.
Draw one digit in each canvas, or enter digits in the first three calculator
fields to display random samples from the MNIST test set. The classifier estimates labels for handwritten input. Enter a finite power from -20 to 20 or select one of the
153 MNIST powers, then select Solve.
The generated image appears beside the drawing area. The decoder receives no
target image or target digit label. If the latent solution is inadmissible, the
page reports this instead of showing a valid completion. If the digits and power have no integer solution from 0 to 9, the result stays
blank and the page shows “No image generated.”

The calculator preserves the entered relation A : B :: C : D and solves
m_p(A,D) = m_p(B,C). It supports fractional and negative powers for positive inputs,
the geometric case at p=0, and nonnegative input values. Zero inputs use positive
powers or the geometric convention at zero; negative powers at zero are not used.
Multiple powers, absent finite solutions and infinite limiting cases are reported
explicitly. Select **Use this power** to transfer a unique result to the drawing
panel; the fourth calculator value is never passed to image inference.

The Images page also includes a Kuzushiji-49 demo for vowel changes across
hiragana. It loads a separate recognition and generation model on demand,
with explicit consonant and vowel features in the generative latent code.
The kana models were trained on the [Kuzushiji-49 dataset](https://github.com/rois-codh/kmnist#kuzushiji-49)
(CODH), adapted from the Kuzushiji Dataset (NIJL and others), under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## GitHub Pages

In **Settings > Pages > Source**, select **GitHub Actions**. The included workflow
publishes `dist/` on pushes to main. No build step, API key or inference backend is
needed. Relative asset paths support project sites.

The first download is approximately 44 MB. The MNIST VAE and digit classifier load on entry.
The Kuzushiji models load when used. All runtime files are hosted with the page. No analytics,
external inference API or handwriting upload is used.

## Development validation

The original pretrained weights are exported without retraining or quantization.
Development checks compare browser WASM output against PyTorch on seven analogies,
and check the power calculator against 210 independent, 70-digit generalized-mean
solutions plus degenerate and invalid cases. Desktop and mobile interaction are
also exercised in Chrome.

To regenerate the model assets, use the original notebook project's `model.py`,
`models/current_power_nlg.pt`, `models/classifier.pt`, and MNIST test data:

```sh
pip install torch torchvision numpy onnx onnxruntime playwright mpmath
npm pack onnxruntime-web@1.31.1
python scripts/export_models.py --source /path/to/notebook/project
python scripts/browser_check.py
```

The original Python training environment is not required to run the website.
ONNX Runtime Web is pinned to 1.31.1, under the MIT license. Its copyright and
third-party notices are included in `dist/vendor/`; notice files were retained
from the installed ONNX Runtime Python package (1.32.0).
