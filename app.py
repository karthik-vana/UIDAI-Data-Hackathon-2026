from flask import Flask, render_template, request, jsonify
import pickle
import numpy as np
import pandas as pd
from datetime import datetime

app = Flask(__name__)

# Load models
with open('demand_forecast_model.pkl', 'rb') as f:
    forecast_model = pickle.load(f)

with open('disparity_classifier.pkl', 'rb') as f:
    classifier_model = pickle.load(f)

with open('anomaly_detector.pkl', 'rb') as f:
    anomaly_model = pickle.load(f)

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/predict', methods=['POST'])
def predict():
    try:
        data = request.json

        # Extract features
        features = [
            data.get('year', 2024),
            data.get('month', 1),
            data.get('quarter', 1),
            data.get('day_of_week', 0),
            data.get('is_weekend', 0),
            data.get('rolling_mean_7', 100),
            data.get('rolling_std_7', 10),
            data.get('rolling_mean_14', 100),
            data.get('lag_7', 100),
            data.get('lag_30', 100),
            data.get('children_ratio', 0.3),
            data.get('adult_ratio', 0.7)
        ]

        # Make prediction
        prediction = forecast_model.predict([features])[0]

        return jsonify({
            'success': True,
            'predicted_enrollment': int(prediction),
            'message': f'Predicted enrollment: {int(prediction):,} people'
        })

    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        })

@app.route('/classify', methods=['POST'])
def classify():
    try:
        data = request.json
        features = [
            data.get('year', 2024),
            data.get('month', 1),
            data.get('quarter', 1),
            data.get('day_of_week', 0),
            data.get('is_weekend', 0),
            data.get('rolling_mean_7', 100),
            data.get('rolling_std_7', 10),
            data.get('rolling_mean_14', 100),
            data.get('lag_7', 100),
            data.get('lag_30', 100),
            data.get('children_ratio', 0.3),
            data.get('adult_ratio', 0.7)
        ]

        category = classifier_model.predict([features])[0]

        return jsonify({
            'success': True,
            'category': category,
            'message': f'District category: {category}'
        })

    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        })

@app.route('/detect_anomaly', methods=['POST'])
def detect_anomaly():
    try:
        data = request.json
        features = [
            data.get('total_enrollment', 100),
            data.get('rolling_mean_7', 100),
            data.get('rolling_std_7', 10),
            data.get('growth_rate', 0)
        ]

        result = anomaly_model.predict([features])[0]
        is_anomaly = result == -1

        return jsonify({
            'success': True,
            'is_anomaly': bool(is_anomaly),
            'message': 'Anomaly detected!' if is_anomaly else 'Normal pattern'
        })

    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
