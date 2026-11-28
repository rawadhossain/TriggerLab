# l1-fixedpoint-trigger

Does a CMS-style anomaly-detection Level-1 trigger still keep a stable rate and its
signal efficiency when the neural network runs in FPGA fixed-point arithmetic?

Work in progress. See `docs/SPEC.md` for the plan and `docs/DECISIONS.md` for decisions.

## Data

CMS 2016 Open Data derived L1 jet samples, Zenodo DOI 10.5281/zenodo.17399948 (CC BY 4.0).

```bash
conda env create -f env/environment.yml
conda activate l1trig
pip install -e .
python -m l1trig.data.download
```

## Built on

- Emami et al., "Towards a Self-Driving Trigger at the LHC", arXiv:2601.08910
- Ding et al., "Learning to Trigger: Reinforcement Learning at the Large Hadron Collider", arXiv:2606.23993
