#!/bin/sh
cd "$(dirname "$0")"
python3 -m pip install -q -r requirements.txt
python3 make_sample_data.py
(sleep 2; open http://127.0.0.1:5050) &
python3 app.py
