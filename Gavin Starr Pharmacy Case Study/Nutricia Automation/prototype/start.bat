@echo off
cd /d "%~dp0"
python -m pip install -q -r requirements.txt
python make_sample_data.py
start "" http://127.0.0.1:5050
python app.py
