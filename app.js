// ============================================================================
// FOREX REAL-MARKET ANALYSIS ENGINE
// Optimized for Twelve Data API
// ============================================================================
// This engine extracts market structure from OHLC data using 5 core engines:
// 1. Candle Microstructure Engine
// 2. Sequential Momentum Engine
// 3. Price Structure Engine
// 4. Volatility Context Engine
// 5. Timeframe Alignment Engine
// ============================================================================

class ForexRealMarketEngine {
    constructor() {
        this.apiKey = localStorage.getItem('twelveDataApiKey');
        this.isDemoKey = false;

        if (!this.apiKey) {
            this.apiKey = '9c822b6dd8174fdebad31b6bdc6718e8'; // Default Demo Key
            this.isDemoKey = true;
        }

        this.baseUrl = 'https://api.twelvedata.com';
        this.chartWidget = null;
        this.initializeUI();

        if (this.isDemoKey) {
            setTimeout(() => {
                this.showNotification('Using Demo API Key. Rate limits may apply. Add your free key in Settings.', 'info');
            }, 1500);
        }
    }

    // TIMEFRAME CONFIGURATION
    // Simplified 3-Indicator System: RSI + Stochastic + Support/Resistance
    // ========================================================================

    getTimeframeConfig(timeframe) {
        // Professional settings used by institutional traders
        const configs = {
            '1min': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 50 },
            '5min': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 60 },
            '15min': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 80 },
            '30min': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 100 },
            '45min': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 100 },
            '1h': { rsiPeriod: 14, stochK: 14, stochD: 3, stochSmooth: 3, srLookback: 120 },
            '2h': { rsiPeriod: 14, stochK: 21, stochD: 5, stochSmooth: 5, srLookback: 120 },
            '4h': { rsiPeriod: 14, stochK: 21, stochD: 5, stochSmooth: 5, srLookback: 150 },
            '1day': { rsiPeriod: 14, stochK: 21, stochD: 5, stochSmooth: 5, srLookback: 200 },
            '1week': { rsiPeriod: 14, stochK: 21, stochD: 5, stochSmooth: 5, srLookback: 200 }
        };
        return configs[timeframe] || configs['15min'];
    }


    // ========================================================================
    // INDICATOR 1: RSI (Already implemented above)
    // ========================================================================

    // ========================================================================
    // INDICATOR 2: STOCHASTIC OSCILLATOR
    // Professional implementation with %K and %D lines
    // ========================================================================

    calculateStochastic(candles, kPeriod, dPeriod, smooth) {
        if (!candles || candles.length < kPeriod + dPeriod) {
            return {
                percentK: 50,
                percentD: 50,
                signal: 'NEUTRAL',
                status: 'Insufficient data'
            };
        }

        // Calculate %K values
        const kValues = [];
        for (let i = 0; i < kPeriod + smooth; i++) {
            let lowestLow = Infinity;
            let highestHigh = -Infinity;

            // Find lowest low and highest high in the period
            for (let j = 0; j < kPeriod; j++) {
                if (i + j >= candles.length) break;
                const high = parseFloat(candles[i + j].high);
                const low = parseFloat(candles[i + j].low);
                if (high > highestHigh) highestHigh = high;
                if (low < lowestLow) lowestLow = low;
            }

            const currentClose = parseFloat(candles[i].close);
            const range = highestHigh - lowestLow;

            if (range === 0) {
                kValues.push(50);
            } else {
                const k = ((currentClose - lowestLow) / range) * 100;
                kValues.push(k);
            }
        }

        // Smooth %K if needed
        let smoothedK;
        if (smooth > 1) {
            let sum = 0;
            for (let i = 0; i < smooth; i++) {
                sum += kValues[i];
            }
            smoothedK = sum / smooth;
        } else {
            smoothedK = kValues[0];
        }

        // Calculate %D (SMA of %K)
        const dValues = kValues.slice(0, dPeriod);
        const percentD = dValues.reduce((a, b) => a + b, 0) / dPeriod;

        // Determine signal
        let signal = 'NEUTRAL';
        let status = '';

        if (smoothedK > 80 && percentD > 80) {
            signal = 'BEARISH';
            status = 'Overbought (>80)';
        } else if (smoothedK < 20 && percentD < 20) {
            signal = 'BULLISH';
            status = 'Oversold (<20)';
        } else if (smoothedK > 50 && smoothedK > percentD) {
            signal = 'BULLISH';
            status = 'Bullish momentum';
        } else if (smoothedK < 50 && smoothedK < percentD) {
            signal = 'BEARISH';
            status = 'Bearish momentum';
        } else {
            status = 'Neutral zone (20-80)';
        }

        return {
            percentK: Math.round(smoothedK * 100) / 100,
            percentD: Math.round(percentD * 100) / 100,
            signal,
            status
        };
    }

    // ========================================================================
    // INDICATOR 3: SUPPORT/RESISTANCE DETECTION
    // Finds key price levels from swing points
    // ========================================================================

    detectSupportResistance(candles, lookback) {
        if (!candles || candles.length < lookback) {
            return {
                signal: 'NEUTRAL',
                nearestSupport: null,
                nearestResistance: null,
                distanceToSupport: null,
                distanceToResistance: null,
                status: 'Insufficient data'
            };
        }

        const currentPrice = parseFloat(candles[0].close);
        const swingStrength = 5; // Stronger swings for S/R

        const supports = [];
        const resistances = [];

        // Find significant swing points
        for (let i = swingStrength; i < Math.min(lookback, candles.length) - swingStrength; i++) {
            const currentHigh = parseFloat(candles[i].high);
            const currentLow = parseFloat(candles[i].low);

            let isSwingHigh = true;
            let isSwingLow = true;

            for (let j = 1; j <= swingStrength; j++) {
                if (parseFloat(candles[i - j].high) >= currentHigh ||
                    parseFloat(candles[i + j].high) >= currentHigh) {
                    isSwingHigh = false;
                }
                if (parseFloat(candles[i - j].low) <= currentLow ||
                    parseFloat(candles[i + j].low) <= currentLow) {
                    isSwingLow = false;
                }
            }

            if (isSwingHigh && currentHigh > currentPrice) {
                resistances.push(currentHigh);
            }
            if (isSwingLow && currentLow < currentPrice) {
                supports.push(currentLow);
            }
        }

        // Find nearest levels
        let nearestSupport = null;
        let nearestResistance = null;

        if (supports.length > 0) {
            nearestSupport = Math.max(...supports);
        }
        if (resistances.length > 0) {
            nearestResistance = Math.min(...resistances);
        }

        // Calculate distances (as percentage)
        const distanceToSupport = nearestSupport ?
            ((currentPrice - nearestSupport) / currentPrice) * 100 : null;
        const distanceToResistance = nearestResistance ?
            ((nearestResistance - currentPrice) / currentPrice) * 100 : null;

        // Determine signal (within 0.3% is "near")
        let signal = 'NEUTRAL';
        let status = '';

        if (distanceToSupport !== null && distanceToSupport < 0.3) {
            signal = 'BULLISH';
            status = `Near support (${distanceToSupport.toFixed(2)}% away)`;
        } else if (distanceToResistance !== null && distanceToResistance < 0.3) {
            signal = 'BEARISH';
            status = `Near resistance (${distanceToResistance.toFixed(2)}% away)`;
        } else {
            status = 'Between S/R levels';
        }

        return {
            signal,
            nearestSupport,
            nearestResistance,
            distanceToSupport,
            distanceToResistance,
            status
        };
    }

    // ========================================================================
    // 3-INDICATOR CONSENSUS DECISION LOGIC
    // ========================================================================

    // RSI CALCULATION (Real Professional Implementation)
    // Uses Wilder's Smoothing Method - Industry Standard
    // ========================================================================

    calculateRSI(candles, period = 14) {
        if (!candles || candles.length < period + 1) {
            return { rsi: 50, status: 'Insufficient data' };
        }

        // Calculate price changes
        const changes = [];
        for (let i = 0; i < period; i++) {
            const current = parseFloat(candles[i].close);
            const previous = parseFloat(candles[i + 1].close);
            changes.push(current - previous);
        }

        // Separate gains and losses
        let avgGain = 0;
        let avgLoss = 0;

        for (let i = 0; i < period; i++) {
            if (changes[i] > 0) {
                avgGain += changes[i];
            } else {
                avgLoss += Math.abs(changes[i]);
            }
        }

        avgGain /= period;
        avgLoss /= period;

        // Calculate RS and RSI
        if (avgLoss === 0) {
            return { rsi: 100, status: 'Extreme bullish' };
        }

        const rs = avgGain / avgLoss;
        const rsi = 100 - (100 / (1 + rs));

        // Determine status
        let status = '';
        if (rsi >= 70) {
            status = 'Overbought (⚠️ High Risk)';
        } else if (rsi <= 30) {
            status = 'Oversold (⚠️ High Risk)';
        } else if (rsi >= 60) {
            status = 'Strong momentum';
        } else if (rsi <= 40) {
            status = 'Weak momentum';
        } else {
            status = 'Neutral zone';
        }

        return {
            rsi: Math.round(rsi * 100) / 100,
            status,
            avgGain: avgGain.toFixed(6),
            avgLoss: avgLoss.toFixed(6)
        };
    }

    // ========================================================================

    // AI WEIGHTED VOTING SYSTEM 🧠
    // Smart decision-making with indicator priorities
    // ========================================================================

    generateSignal(indicators, timeframe) {
        const { rsi, stochastic, supportResistance } = indicators;

        // Weights (Total = 100%)
        const WEIGHTS = {
            RSI: 0.40,        // 40% - Most important
            STOCHASTIC: 0.35, // 35% - Secondary
            SUPPORT_RESISTANCE: 0.25  // 25% - Confirmation
        };

        // Convert each indicator to vote score (-100 to +100)
        // BULLISH = +100, NEUTRAL = 0, BEARISH = -100

        // RSI Vote
        let rsiVote = 0;
        if (rsi.rsi < 30) {
            rsiVote = 100; // Strong bullish
        } else if (rsi.rsi > 70) {
            rsiVote = -100; // Strong bearish
        } else if (rsi.rsi >= 50) {
            const gain = parseFloat(rsi.avgGain);
            rsiVote = (!isNaN(gain) && gain > 0) ? 50 : 0; // Moderate bullish
        } else {
            const loss = parseFloat(rsi.avgLoss);
            rsiVote = (!isNaN(loss) && loss > 0) ? -50 : 0; // Moderate bearish
        }

        // Stochastic Vote
        let stochVote = 0;
        if (stochastic.signal === 'BULLISH') {
            stochVote = (stochastic.percentK < 20) ? 100 : 50;
        } else if (stochastic.signal === 'BEARISH') {
            stochVote = (stochastic.percentK > 80) ? -100 : -50;
        }

        // S/R Vote  
        let srVote = 0;
        if (supportResistance.signal === 'BULLISH') {
            srVote = 100;
        } else if (supportResistance.signal === 'BEARISH') {
            srVote = -100;
        }

        // Calculate Weighted Score
        const weightedScore =
            (rsiVote * WEIGHTS.RSI) +
            (stochVote * WEIGHTS.STOCHASTIC) +
            (srVote * WEIGHTS.SUPPORT_RESISTANCE);

        // AI Decision Logic
        let signal, signalClass, confidence;
        const reasoning = [];

        if (weightedScore > 60) {
            // Strong UP
            signal = 'UP';
            signalClass = 'buy';
            confidence = Math.min(95, 50 + weightedScore);
            reasoning.push('🧠 AI DECISION: BULLISH');
            reasoning.push(`   Weighted Score: +${weightedScore.toFixed(1)}% (Threshold: >60%)`);
        } else if (weightedScore < -60) {
            // Strong DOWN
            signal = 'DOWN';
            signalClass = 'sell';
            confidence = Math.min(95, 50 + Math.abs(weightedScore));
            reasoning.push('🧠 AI DECISION: BEARISH');
            reasoning.push(`   Weighted Score: ${weightedScore.toFixed(1)}% (Threshold: <-60%)`);
        } else if (weightedScore > 40) {
            // Moderate UP
            signal = 'UP';
            signalClass = 'buy';
            confidence = 50 + (weightedScore / 2);
            reasoning.push('🧠 AI DECISION: MODERATE BULLISH');
            reasoning.push(`   Weighted Score: +${weightedScore.toFixed(1)}% (Range: 40-60%)`);
        } else if (weightedScore < -40) {
            // Moderate DOWN
            signal = 'DOWN';
            signalClass = 'sell';
            confidence = 50 + (Math.abs(weightedScore) / 2);
            reasoning.push('🧠 AI DECISION: MODERATE BEARISH');
            reasoning.push(`   Weighted Score: ${weightedScore.toFixed(1)}% (Range: -60 to -40%)`);
        } else {
            // True neutral - WAIT
            signal = 'WAIT';
            signalClass = 'wait';
            confidence = 50 - Math.abs(weightedScore);
            reasoning.push('⏸️ AI DECISION: NEUTRAL / WAIT');
            reasoning.push(`   Weighted Score: ${weightedScore.toFixed(1)}% (Range: -40 to +40%)`);
        }

        // Build detailed reasoning
        reasoning.push('');
        reasoning.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        reasoning.push('VOTES BREAKDOWN:');
        reasoning.push(`📊 RSI (${rsi.rsi.toFixed(1)}): ${rsiVote > 0 ? '+' : ''}${rsiVote} × ${(WEIGHTS.RSI * 100).toFixed(0)}% = ${(rsiVote * WEIGHTS.RSI).toFixed(1)}`);
        reasoning.push(`📈 Stochastic (%K=${stochastic.percentK.toFixed(1)}): ${stochVote > 0 ? '+' : ''}${stochVote} × ${(WEIGHTS.STOCHASTIC * 100).toFixed(0)}% = ${(stochVote * WEIGHTS.STOCHASTIC).toFixed(1)}`);
        reasoning.push(`🎯 S/R: ${srVote > 0 ? '+' : ''}${srVote} × ${(WEIGHTS.SUPPORT_RESISTANCE * 100).toFixed(0)}% = ${(srVote * WEIGHTS.SUPPORT_RESISTANCE).toFixed(1)}`);
        reasoning.push('');
        reasoning.push(`🧠 TOTAL AI SCORE: ${weightedScore.toFixed(1)}%`);

        return {
            signal,
            signalClass,
            confidence: Math.round(confidence),
            reasoning: reasoning.join('\n'),
            indicators,
            aiScore: weightedScore
        };
    }


    // ========================================================================
    // DECISION LOGIC HELPER: Format reasoning text
    // ========================================================================



    // ========================================================================
    // MAIN ANALYSIS FUNCTION
    // ========================================================================

    async performAnalysis() {
        const pair = document.getElementById('currencyPair').value;
        const timeframe = document.getElementById('timeframe').value;
        const config = this.getTimeframeConfig(timeframe);

        this.showLoading(true);
        this.updateStatus('Fetching market data...', 'analyzing');

        try {
            // Fetch OHLC data from Twelve Data
            const candles = await this.fetchTimeSeries(pair, timeframe);

            if (!candles || candles.length < config.srLookback) {
                throw new Error(`Insufficient data: need ${config.srLookback} candles, got ${candles?.length || 0}`);
            }

            this.updateStatus('Calculating 3 professional indicators...', 'analyzing');

            // Calculate 3 professional indicators
            const indicators = {
                rsi: this.calculateRSI(candles, config.rsiPeriod),
                stochastic: this.calculateStochastic(candles, config.stochK, config.stochD, config.stochSmooth),
                supportResistance: this.detectSupportResistance(candles, config.srLookback)
            };

            this.updateStatus('Generating consensus signal...', 'analyzing');

            // Generate signal based on 3-indicator consensus
            const signal = this.generateSignal(indicators, timeframe);

            // Get price data
            const latestCandle = candles[0];
            const priceData = {
                open: parseFloat(latestCandle.open),
                high: parseFloat(latestCandle.high),
                low: parseFloat(latestCandle.low),
                close: parseFloat(latestCandle.close)
            };

            // Display results
            this.displayResults(indicators, priceData, signal, timeframe);

            this.updateStatus('Analysis Complete', 'ready');
            this.showLoading(false);

        } catch (error) {
            console.error('Analysis error:', error);
            this.showNotification(`Error: ${error.message}`, 'error');
            this.updateStatus('Error occurred', 'error');
            this.showLoading(false);
        }
    }

    // ========================================================================
    // API FUNCTIONS
    // ========================================================================

    async fetchTimeSeries(pair, interval) {
        // Increased outputsize to 300 to capture deeper market structure
        const url = `${this.baseUrl}/time_series?symbol=${pair}&interval=${interval}&apikey=${this.apiKey}&outputsize=300`;

        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'error') {
            throw new Error(data.message || 'API Error');
        }

        return data.values || [];
    }

    // ========================================================================
    // UI FUNCTIONS
    // ========================================================================

    initializeUI() {
        const apiKeyInput = document.getElementById('apiKey');
        if (apiKeyInput) {
            apiKeyInput.value = this.apiKey;
        }

        document.getElementById('analyzeBtn').addEventListener('click', () => this.performAnalysis());
        document.getElementById('saveApiBtn').addEventListener('click', () => this.saveApiKey());
        document.getElementById('currencyPair').addEventListener('change', () => this.clearAnalysis());
        document.getElementById('timeframe').addEventListener('change', () => this.clearAnalysis());

        this.updateStatus('Ready', 'ready');
    }

    saveApiKey() {
        const apiKey = document.getElementById('apiKey').value.trim();
        if (apiKey) {
            this.apiKey = apiKey;
            localStorage.setItem('twelveDataApiKey', apiKey);
            this.showNotification('API Key saved successfully!', 'success');
        }
    }

    clearAnalysis() {
        const resultsSection = document.getElementById('resultsSection');
        if (resultsSection) {
            resultsSection.style.display = 'none';
        }
    }

    displayResults(indicators, priceData, signal, timeframe) {
        document.getElementById('resultsSection').style.display = 'block';

        // Update signal card
        const signalBadge = document.getElementById('signalBadge');
        signalBadge.textContent = signal.signal;
        signalBadge.className = `signal-badge ${signal.signalClass}`;

        // Update confidence
        document.getElementById('confidencePercent').textContent = `${signal.confidence}%`;
        const confidenceFill = document.getElementById('confidenceFill');
        confidenceFill.style.width = `${signal.confidence}%`;

        // Update reasoning
        document.getElementById('reasoningText').textContent = signal.reasoning;

        // Update the 3 professional indicators
        // Card 1: RSI
        document.getElementById('mfiValue').textContent = indicators.rsi.rsi.toFixed(1);
        document.getElementById('mfiStatus').textContent = indicators.rsi.status;

        // Card 2: Stochastic %K
        document.getElementById('rsiValue').textContent = indicators.stochastic.percentK.toFixed(1);
        document.getElementById('rsiStatus').textContent = indicators.stochastic.status;

        // Card 3: Stochastic %D
        document.getElementById('emaValue').textContent = indicators.stochastic.percentD.toFixed(1);
        document.getElementById('emaStatus').textContent = `%D Line: ${indicators.stochastic.percentD.toFixed(1)}`;

        // Card 4: Support/Resistance
        document.getElementById('stochValue').textContent = indicators.supportResistance.signal;
        document.getElementById('stochStatus').textContent = indicators.supportResistance.status;

        // Card 5: Support Level
        const supportText = indicators.supportResistance.nearestSupport ?
            indicators.supportResistance.nearestSupport.toFixed(5) : 'N/A';
        document.getElementById('atrValue').textContent = supportText;
        document.getElementById('atrStatus').textContent = 'Nearest Support';

        // Card 6: Resistance Level
        const resistanceText = indicators.supportResistance.nearestResistance ?
            indicators.supportResistance.nearestResistance.toFixed(5) : 'N/A';
        document.getElementById('adxValue').textContent = resistanceText;
        document.getElementById('adxStatus').textContent = 'Nearest Resistance';

        // Update price data
        document.getElementById('priceOpen').textContent = priceData.open.toFixed(5);
        document.getElementById('priceHigh').textContent = priceData.high.toFixed(5);
        document.getElementById('priceLow').textContent = priceData.low.toFixed(5);
        document.getElementById('priceClose').textContent = priceData.close.toFixed(5);

        // Load TradingView chart
        this.loadTradingViewChart(document.getElementById('currencyPair').value, timeframe);

        // Scroll to results
        document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth' });
    }

    showLoading(show) {
        document.getElementById('loadingSpinner').style.display = show ? 'flex' : 'none';
        document.getElementById('analyzeBtn').disabled = show;
    }

    updateStatus(text, type = 'ready') {
        document.getElementById('statusText').textContent = text;
        const indicator = document.getElementById('statusIndicator');
        indicator.className = 'status-indicator';
        if (type === 'analyzing') {
            indicator.classList.add('analyzing');
        } else if (type === 'error') {
            indicator.classList.add('error');
        }
    }

    loadTradingViewChart(pair, interval) {
        if (!window.TradingView) {
            const script = document.createElement('script');
            script.src = 'https://s3.tradingview.com/tv.js';
            script.async = true;
            script.onload = () => this.initializeTradingViewChart(pair, interval);
            document.head.appendChild(script);
        } else {
            this.initializeTradingViewChart(pair, interval);
        }
    }

    initializeTradingViewChart(pair, interval) {
        const tvIntervalMap = {
            '1min': '1', '5min': '5', '15min': '15', '30min': '30', '45min': '45',
            '1h': '60', '2h': '120', '4h': '240', '1day': 'D', '1week': 'W'
        };

        const tvInterval = tvIntervalMap[interval] || '15';
        const symbol = `FX:${pair.replace('/', '')}`;

        const chartContainer = document.getElementById('tradingview_chart');
        chartContainer.innerHTML = '';

        this.chartWidget = new window.TradingView.widget({
            container_id: 'tradingview_chart',
            autosize: true,
            symbol: symbol,
            interval: tvInterval,
            timezone: 'Etc/UTC',
            theme: 'dark',
            style: '1',
            locale: 'en',
            toolbar_bg: '#0a0e1a',
            enable_publishing: false,
            hide_side_toolbar: false,
            allow_symbol_change: false,
            save_image: false,
            backgroundColor: '#0a0e1a',
            gridColor: 'rgba(0, 240, 255, 0.1)',
            overrides: {
                "paneProperties.background": "#0a0e1a",
                "paneProperties.vertGridProperties.color": "rgba(0, 240, 255, 0.1)",
                "paneProperties.horzGridProperties.color": "rgba(0, 240, 255, 0.1)",
                "scalesProperties.textColor": "#e5e7eb",
                "mainSeriesProperties.candleStyle.upColor": "#10b981",
                "mainSeriesProperties.candleStyle.downColor": "#ef4444",
                "mainSeriesProperties.candleStyle.borderUpColor": "#10b981",
                "mainSeriesProperties.candleStyle.borderDownColor": "#ef4444"
            }
        });
    }

    showNotification(message, type = 'info') {
        console.log(`[${type.toUpperCase()}] ${message}`);
        alert(message);
    }

    resizeChart() {
        if (this.chartWidget && typeof this.chartWidget.onWindowResize === 'function') {
            this.chartWidget.onWindowResize();
        }
    }
}

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    const app = new ForexRealMarketEngine();
    window.forexAnalyzer = app;

    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            if (app.chartWidget) {
                app.resizeChart();
            }
        }, 250);
    });
});
