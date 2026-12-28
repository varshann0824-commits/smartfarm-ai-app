import { useEffect, useRef, useState } from 'react';
import { PageWrapper } from '@/components/PageWrapper';
import { DataBadge, SourceInfo } from '@/components/DataBadges';
import { AnalysisSheet, type AnalysisState } from '@/components/AnalysisSheet';
import { useApp } from '@/context/AppContext';
import { calculateFarmEconomics, type FarmEconomicsInput, type EconomicsResult } from '@/services/farmEconomicsService';
import {
  CROP_OPTIONS,
  fetchMarketPrices,
  filterPricesByCrop,
  formatMarketDate,
  getDemoMarketPrices,
  rankMarketPricesByLocation,
  type MarketResult,
} from '@/services/marketService';
import type { MarketPrice } from '@/types';
import { Wallet, TrendingUp, TrendingDown, Calculator } from 'lucide-react';

interface SelectedMarketPrice {
  crop: string;
  commodity: string;
  price: number;
  marketName: string;
  quotationDate: string;
}

export function ProfitPage() {
  const { t, demoMode, location } = useApp();
  const [inputs, setInputs] = useState<FarmEconomicsInput>({
    landArea: 1, seedCost: 0, fertilizerCost: 0, cropProtectionCost: 0,
    labourCost: 0, irrigationCost: 0, machineryCost: 0, transportCost: 0,
    otherCost: 0, expectedYield: 0, expectedPrice: 0,
  });
  const [selectedCrop, setSelectedCrop] = useState(CROP_OPTIONS[0].value);
  const [marketResult, setMarketResult] = useState<MarketResult | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [selectedMarketPrice, setSelectedMarketPrice] = useState<SelectedMarketPrice | null>(null);
  const [result, setResult] = useState<EconomicsResult | null>(null);
  const [resultTransportCost, setResultTransportCost] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetState, setSheetState] = useState<AnalysisState>('idle');
  const marketRequestId = useRef(0);

  useEffect(() => () => {
    marketRequestId.current += 1;
  }, []);

  const district = location.district.trim();
  const state = location.state.trim();
  const hasConfiguredLocation = location.source !== 'fallback' && Boolean(district || state);

  const handleCropChange = (crop: string) => {
    marketRequestId.current += 1;
    if (selectedMarketPrice && inputs.expectedPrice === selectedMarketPrice.price) {
      setInputs(current => ({ ...current, expectedPrice: 0 }));
    }
    setSelectedCrop(crop);
    setMarketResult(null);
    setMarketError(null);
    setMarketLoading(false);
    setSelectedMarketPrice(null);
  };

  const handleFetchMarketPrices = async () => {
    marketRequestId.current += 1;
    const requestId = marketRequestId.current;
    setMarketLoading(true);
    setMarketError(null);
    setMarketResult(null);
    setSelectedMarketPrice(null);

    if (!demoMode && !hasConfiguredLocation) {
      setMarketError('Set a farmer location with a state or district before fetching live mandi prices. Demo mode is the only source of sample prices.');
      setMarketLoading(false);
      return;
    }

    try {
      const response = demoMode
        ? getDemoMarketPrices()
        : await fetchMarketPrices(state || undefined, selectedCrop, undefined, {
          district: district || undefined,
        });
      if (requestId !== marketRequestId.current) return;

      const prices = rankMarketPricesByLocation(
        filterPricesByCrop(response.prices, selectedCrop),
        {
          state: state || undefined,
          district: district || undefined,
          latitude: location.latitude,
          longitude: location.longitude,
        },
      );
      setMarketResult({ ...response, prices });
    } catch {
      if (requestId === marketRequestId.current) {
        setMarketError(demoMode
          ? 'Demo sample prices could not be loaded. Please try again.'
          : 'Live mandi prices are unavailable right now. No sample prices have been substituted. Please try again.');
      }
    } finally {
      if (requestId === marketRequestId.current) setMarketLoading(false);
    }
  };

  const chooseMarketPrice = (price: MarketPrice) => {
    const modalPrice = price.modalPrice;
    if (typeof modalPrice !== 'number' || !Number.isFinite(modalPrice) || modalPrice < 0) return;
    if (price.validationWarnings?.length) return;
    if (filterPricesByCrop([price], selectedCrop).length === 0) return;
    setInputs(current => ({ ...current, expectedPrice: modalPrice }));
    setSelectedMarketPrice({
      crop: selectedCrop,
      commodity: price.commodity,
      price: modalPrice,
      marketName: price.market,
      quotationDate: price.date,
    });
  };

  const handleCalculate = () => {
    const transportCost = inputs.transportCost;
    setSheetOpen(true);
    setSheetState('analyzing');
    setTimeout(() => {
      const r = calculateFarmEconomics(inputs);
      setResult(r);
      setResultTransportCost(transportCost);
      setSheetState(r.result ? 'success' : 'error');
    }, 1000);
  };

  const costFields: { key: keyof FarmEconomicsInput; label: string; icon: string }[] = [
    { key: 'seedCost', label: 'Seed Cost', icon: '🌱' },
    { key: 'fertilizerCost', label: 'Fertilizer / Inputs', icon: '🧪' },
    { key: 'cropProtectionCost', label: 'Crop Protection', icon: '🛡' },
    { key: 'labourCost', label: 'Labour', icon: '👷' },
    { key: 'irrigationCost', label: 'Irrigation', icon: '💧' },
    { key: 'machineryCost', label: 'Machinery', icon: '🚜' },
    { key: 'transportCost', label: 'Transport', icon: '🚚' },
    { key: 'otherCost', label: 'Other Costs', icon: '📦' },
  ];

  return (
    <PageWrapper title={`\u{1F4B0} ${t('profit')}`}>
      <div className="card mb-4 bg-amber-50 border-amber-200">
        <p className="text-sm text-amber-800">
          📊 ESTIMATE — This calculator provides estimates only. Actual costs and revenue may vary. Never use this as a guarantee of income.
        </p>
      </div>

      {/* Land Area */}
      <div className="card mb-4">
        <label htmlFor="profit-land-area" className="text-sm font-medium text-stone-600 block mb-1">Land Area (acres)</label>
        <input
          id="profit-land-area"
          type="number"
          min="0"
          step="0.1"
          value={inputs.landArea}
          onChange={e => setInputs(d => ({ ...d, landArea: parseFloat(e.target.value) || 0 }))}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-green-600"
        />
      </div>

      {/* Costs */}
      <div className="card mb-4">
        <h3 className="font-bold text-stone-800 mb-3">Your Costs (Rs.)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {costFields.map(f => (
            <div key={f.key}>
              <label htmlFor={`profit-${f.key}`} className="text-xs font-medium text-stone-500 block mb-1">{f.icon} {f.label}</label>
              <input
                id={`profit-${f.key}`}
                type="number"
                min="0"
                value={inputs[f.key]}
                onChange={e => setInputs(d => ({ ...d, [f.key]: parseFloat(e.target.value) || 0 }))}
                placeholder="0"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-green-600"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Revenue Inputs */}
      <div className="card mb-4">
        <h3 className="font-bold text-stone-800 mb-3">Expected Revenue</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="profit-expected-yield" className="text-xs font-medium text-stone-500 block mb-1">Expected Yield (quintal)</label>
            <input
              id="profit-expected-yield"
              type="number"
              min="0"
              step="0.1"
              value={inputs.expectedYield}
              onChange={e => setInputs(d => ({ ...d, expectedYield: parseFloat(e.target.value) || 0 }))}
              placeholder="e.g., 20"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-green-600"
            />
          </div>
          <div>
            <label htmlFor="profit-expected-price" className="text-xs font-medium text-stone-500 block mb-1">Expected Price (Rs./quintal)</label>
            <input
              id="profit-expected-price"
              type="number"
              min="0"
              value={inputs.expectedPrice}
              onChange={e => {
                setSelectedMarketPrice(null);
                setInputs(d => ({ ...d, expectedPrice: parseFloat(e.target.value) || 0 }));
              }}
              placeholder="e.g., 2200"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-green-600"
            />
          </div>
        </div>
        <div className="mt-4 border-t border-stone-100 pt-4">
          <h4 className="font-semibold text-stone-800 mb-2">Mandi price reference</h4>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="profit-market-crop" className="text-xs font-medium text-stone-500 block mb-1">Crop for mandi prices</label>
              <select
                id="profit-market-crop"
                value={selectedCrop}
                onChange={event => handleCropChange(event.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:border-green-600 disabled:bg-stone-100"
              >
                {CROP_OPTIONS.map(crop => (
                  <option key={crop.value} value={crop.value}>{crop.label}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleFetchMarketPrices}
              disabled={marketLoading || (!demoMode && !hasConfiguredLocation)}
              aria-busy={marketLoading}
              className="btn btn-outline touch-target disabled:cursor-not-allowed disabled:opacity-60"
            >
              {marketLoading ? 'Fetching mandi prices…' : 'Fetch Mandi Prices'}
            </button>
          </div>
          {demoMode ? (
            <p className="mt-2 text-xs font-semibold text-orange-800" role="status">DEMO MODE — sample mandi prices only; not live market data.</p>
          ) : (
            <p className="mt-2 text-xs text-stone-500" role="status">
              {hasConfiguredLocation
                ? `Live lookup location: ${[district, state].filter(Boolean).join(', ')}.`
                : 'Live prices require a configured farmer location with a state or district. Configure your location or enable Demo Mode for clearly labelled sample data.'}
            </p>
          )}
          {marketError && <p className="mt-3 text-sm text-red-700" role="alert">{marketError}</p>}
          {marketLoading && <p className="mt-3 text-sm text-stone-500" role="status">Loading prices for the selected crop…</p>}

          {marketResult && (
            <div className="mt-4" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2">
                <DataBadge status={marketResult.isDemo
                  ? 'demo'
                  : marketResult.source.status === 'available'
                    ? 'live'
                    : marketResult.source.status === 'partial'
                      ? 'low'
                      : 'unavailable'} />
                <span className="text-xs text-stone-500">
                  {marketResult.isDemo
                    ? 'DEMO sample data'
                    : marketResult.source.status === 'available'
                      ? 'Live mandi data'
                      : marketResult.source.status === 'partial'
                        ? 'Partial live mandi data'
                        : 'Live data unavailable'}
                </span>
              </div>
              <SourceInfo source={marketResult.source} />
              {marketResult.source.status === 'unavailable' && !marketResult.isDemo ? (
                <div className="card mt-3 border-amber-200 bg-amber-50 text-sm text-amber-900" role="status">
                  Live mandi prices are currently unavailable. No sample prices are shown; you can still enter an expected price manually.
                </div>
              ) : marketResult.prices.length === 0 ? (
                <div className="card mt-3 text-sm text-stone-600" role="status">
                  {marketResult.source.status === 'partial'
                    ? `The partial live response contained no records for ${selectedCrop}. You can still enter an expected price manually.`
                    : `No ${marketResult.isDemo ? 'sample' : 'live'} records were found for ${selectedCrop}. You can still enter an expected price manually.`}
                </div>
              ) : (
                <>
                  <p className="text-xs text-stone-500 mt-3">
                    Select a valid modal price to fill Expected Price. Prices are not ranked as the best net return; compare transport, other costs, quality, and quantities.
                  </p>
                  <div className="grid gap-3 mt-2">
                    {marketResult.prices.map((price, index) => {
                      const selectable = typeof price.modalPrice === 'number'
                        && Number.isFinite(price.modalPrice)
                        && price.modalPrice >= 0
                        && !price.validationWarnings?.length;
                      const priceKey = `${price.market}-${price.district}-${price.state}-${price.commodity}-${price.date}-${index}`;
                      return (
                        <article key={priceKey} className="rounded-lg border border-stone-200 bg-white p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h5 className="font-semibold text-stone-800">{price.market || 'Market name not provided'}</h5>
                              <p className="text-xs text-stone-500">
                                District: {price.district || 'Not provided'} · State: {price.state || 'Not provided'} · {price.commodity}
                              </p>
                            </div>
                            {marketResult.isDemo && <DataBadge status="demo" />}
                          </div>
                          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-sm">
                            <div>
                              <dt className="text-xs text-stone-500">Modal price / quintal</dt>
                              <dd className="font-bold text-green-800">{formatMarketRupees(price.modalPrice)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-stone-500">Minimum / quintal</dt>
                              <dd className="font-medium text-stone-800">{formatMarketRupees(price.minPrice)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-stone-500">Maximum / quintal</dt>
                              <dd className="font-medium text-stone-800">{formatMarketRupees(price.maxPrice)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-stone-500">Arrival date</dt>
                              <dd className="font-medium text-stone-800">{price.date ? formatMarketDate(price.date) : 'Not provided'}</dd>
                            </div>
                          </dl>
                          {price.validationWarnings?.length ? (
                            <p className="mt-2 text-xs text-amber-800">This record has validation warnings and cannot be selected: {price.validationWarnings.join('; ')}.</p>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => chooseMarketPrice(price)}
                            disabled={!selectable || marketLoading}
                            className="btn btn-outline touch-target mt-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Use this modal price
                          </button>
                        </article>
                      );
                    })}
                  </div>
                  {selectedMarketPrice?.crop === selectedCrop && (
                    <p className="mt-2 text-sm text-green-800" role="status">
                      Expected Price filled from {selectedMarketPrice.commodity} at {selectedMarketPrice.marketName}
                      {selectedMarketPrice.quotationDate ? ` on ${formatMarketDate(selectedMarketPrice.quotationDate)}` : ''}:
                      {' '}₹{selectedMarketPrice.price.toLocaleString('en-IN')}/quintal. You can edit it manually above.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <button onClick={handleCalculate} className="btn btn-primary touch-target w-full text-base mb-4">
        <Calculator className="w-5 h-5" /> Calculate Profit
      </button>

      <AnalysisSheet
        open={sheetOpen}
        onClose={() => { setSheetOpen(false); setSheetState('idle'); }}
        state={sheetState}
        title="Farm Economics Result"
        analyzingLabel="Calculating your farm economics..."
      >
        {result?.result && (
          <div className="space-y-3 animate-fade-in">
            <div className={`card ${result.result.estimatedProfit >= 0 ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'}`}>
              <div className="flex items-center gap-3 mb-3">
                {result.result.estimatedProfit >= 0
                  ? <TrendingUp className="w-10 h-10 text-green-600" />
                  : <TrendingDown className="w-10 h-10 text-red-500" />}
                <div>
                  <p className="text-sm text-stone-500">Estimated Profit</p>
                  <p className={`text-2xl font-bold ${result.result.estimatedProfit >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                    ₹{result.result.estimatedProfit.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="ml-auto"><DataBadge status="estimate" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-stone-500">Total Cost</p>
                  <p className="font-bold text-stone-800">₹{result.result.totalCost.toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-stone-500">Gross Revenue</p>
                  <p className="font-bold text-stone-800">₹{result.result.expectedRevenue.toLocaleString('en-IN')}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-stone-500">Estimated proceeds after transport</p>
                  <p className="font-bold text-stone-800">
                    ₹{(result.result.expectedRevenue - resultTransportCost).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-stone-400">Estimate only; subtracts entered transport cost from gross revenue.</p>
                </div>
                <div className="bg-white rounded-lg p-3">
                  <p className="text-xs text-stone-500">Estimated Farm Profit (after all costs)</p>
                  <p className={`font-bold ${result.result.estimatedProfit >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                    ₹{result.result.estimatedProfit.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            <div className="card">
              <h4 className="font-semibold text-stone-800 mb-2">Cost Breakdown</h4>
              <div className="space-y-2">
                {result.result.costBreakdown.map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="text-stone-600">{c.label}</span>
                    <span className="font-medium text-stone-800">₹{c.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>

            <SourceInfo source={result.source} showLastUpdated={false} />

            <div className="card bg-stone-50 text-center text-sm text-stone-500">
              <Wallet className="w-6 h-6 mx-auto mb-1 text-stone-300" />
              This is an estimate only. Actual results depend on market prices, yield, and unforeseen factors.
            </div>
          </div>
        )}
      </AnalysisSheet>
    </PageWrapper>
  );
}

function formatMarketRupees(value: number | null): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `₹${value.toLocaleString('en-IN')}`
    : 'Not available';
}
