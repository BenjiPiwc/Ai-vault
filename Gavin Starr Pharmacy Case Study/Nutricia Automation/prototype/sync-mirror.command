#!/bin/sh
cd "$(dirname "$0")"
.venv/bin/python -c "from pathlib import Path; import make_sample_data as m; m.sync_mirror(Path('sample_data/Master.xlsx'), Path('sample_data/Mirror.xlsx')); print('Mirror updated from Master. Refresh the dashboard.')"
