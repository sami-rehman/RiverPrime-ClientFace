import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../../api';
import SimpleTradingViewWidget from '../SimpleTradingViewWidget';
import TradingViewHeatMap from '../TradingViewHeatMap';
import ErrorBoundary from '../../common/ErrorBoundary';
import { TRADING_SYMBOLS, formatCurrency } from '../../common/constants';

interface DashboardData {
  account_summary: {
    wallet_balance: number;
    trading_balance: number;
    total_balance: number;
    net_profit: number;
    active_trades: number;
    account_count: number;
  };
  recent_trades: any[];
  recent_transactions: any[];
  notifications: any[];
  kyc_status: {
    status: string;
    pending_documents: number;
  };
}

const Dashboard: React.FC = () => {
  const { t, i18n } = useTranslation('dashboard');
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'trades' | 'transactions'>('transactions');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('OANDA:XAUUSD');
  const hasFetchedRef = useRef(false);

  

  useEffect(() => {
    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;
    
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const response = await api.get(endpoints.portal.dashboard());

      if (response.success) {
        setDashboardData(response.data);
      } else {
        setError(response.error || t('errors.fetchFailed'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.network'));
    } finally {
      setLoading(false);
    }
  };


  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">{t('loading.aria')}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        <i className="fas fa-exclamation-triangle me-2" aria-hidden="true"></i>
        {error}
      </div>
    );
  }

  if (!dashboardData || !dashboardData.account_summary) {
    return (
      <div className="alert alert-info" role="alert">
        <i className="fas fa-info-circle me-2" aria-hidden="true"></i>
        {t('empty.unavailable')}
      </div>
    );
  }
  
  return (
    <div> 
      <div className="row mb-3">
        <div className="col-12">
          <h2 className="text-3xl font-semibold mb-1">
            <i className="fas fa-tachometer-alt text-primary me-2" aria-hidden="true"></i>
            {t('title')}
          </h2>
          <span className="text-muted text-md">{t('subtitle')}</span>
        </div>
      </div>

      <div className="row mb-3">
        <div className="col-md-3">
          <div className="card bg-primary text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-xl font-semibold">{t('cards.walletBalance')}</div>
                  <div className="mb-0 text-3xl font-bold">{formatCurrency(dashboardData.account_summary?.wallet_balance || 0)}</div>
                  <small className="opacity-75 text-sm">{t('cards.availableCash')}</small>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-wallet fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-secondary text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-xl font-semibold">{t('cards.tradingBalance')}</div>
                  <div className="mb-0 text-3xl font-bold">{formatCurrency(dashboardData.account_summary?.trading_balance || 0)}</div>
                  <small className="opacity-75 text-sm">
                    {t('cards.tradingAccounts', { count: dashboardData.account_summary?.account_count || 0 })}
                  </small>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-chart-line fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-success text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-xl font-semibold">{t('cards.totalBalance')}</div>
                  <div className="mb-0 text-3xl font-bold">{formatCurrency(dashboardData.account_summary?.total_balance || 0)}</div>
                  <small className="opacity-75 text-sm">{t('cards.walletPlusTrading')}</small>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-coins fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row mb-3">
        <div className="col-md-8">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-body p-0 d-flex flex-column" style={{ height: '450px' }}>
              {/* Tabs Navigation */}
              <div 
                className="d-flex align-items-center border-bottom border-gray-300 gap-2" 
                role="tablist" 
              >
                <button
                  className={`
                    border-0
                    py-2 px-4
                    transition-all duration-300 ease-in-out
                    rounded-t-lg
                    cursor-pointer
                    flex items-center gap-2
                    ${activeTab === 'trades' 
                      ? 'font-semibold text-white bg-blue-600 border-b-[3px] border-blue-600' 
                      : 'font-medium text-gray-500 bg-gray-200 border-b-[3px] border-gray-300'
                    }
                  `}
                  onClick={() => setActiveTab('trades')}
                  type="button"
                  role="tab"
                >
                  <i 
                    className={`fas fa-chart-line text-[0.9rem] transition-colors duration-300 ${
                      activeTab === 'trades' ? 'text-white' : ''
                    }`}
                  ></i>
                  <span>{t('tabs.recentTrades')}</span>
                  {dashboardData?.recent_trades && dashboardData.recent_trades.length > 0 && (
                    <span 
                      className={`
                        badge rounded-pill
                        text-xs py-1 px-2.5
                        font-semibold
                        min-w-[1.5rem]
                        inline-flex items-center justify-center
                        transition-all duration-300
                        ${activeTab === 'trades' 
                          ? 'bg-white text-blue-600 shadow-[0_2px_4px_rgba(255,255,255,0.3)]' 
                          : 'bg-gray-300 text-gray-500 shadow-none'
                        }
                      `}
                    >
                      {dashboardData.recent_trades.length}
                    </span>
                  )}
                </button>
                <button
                  className={`
                    border-0
                    py-2 px-4
                    transition-all duration-300 ease-in-out
                    rounded-t-lg
                    cursor-pointer
                    flex items-center gap-2
                    ${activeTab === 'transactions' 
                      ? 'font-semibold text-white bg-blue-600 border-b-[3px] border-blue-600' 
                      : 'font-medium text-gray-500 bg-gray-200 border-b-[3px] border-transparent'
                    }
                  `}
                  onClick={() => setActiveTab('transactions')}
                  type="button"
                  role="tab"
                >
                  <i 
                    className={`fas fa-chart-line text-[0.9rem] transition-colors duration-300 ${
                      activeTab === 'transactions' ? 'text-white' : ''
                    }`}
                  ></i>
                  <span>{t('tabs.recentTransactions')}</span>
                  {dashboardData?.recent_transactions && dashboardData.recent_transactions.length > 0 && (
                    <span 
                      className={`
                        badge rounded-pill
                        text-xs py-1 px-2.5
                        font-semibold
                        min-w-[1.5rem]
                        inline-flex items-center justify-center
                        transition-all duration-300
                        ${activeTab === 'transactions' 
                          ? 'bg-white text-blue-600 shadow-[0_2px_4px_rgba(255,255,255,0.3)]' 
                          : 'bg-gray-300 text-gray-500 shadow-none'
                        }
                      `}
                    >
                      {dashboardData.recent_transactions.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Tab Content */}
              <div className="tab-content p-3" style={{ flex: 1, overflowY: 'auto' }}>
                {/* Recent Trades Tab */}
                {activeTab === 'trades' && (
                  <div className="tab-pane fade show active">
                    {!dashboardData?.recent_trades || dashboardData.recent_trades.length === 0 ? (
                      <div className="text-center py-4">
                        <i className="fas fa-chart-line fa-3x text-muted mb-3"></i>
                        <h6 className="text-muted">{t('emptyTrades.title')}</h6>
                        <p className="text-muted small">{t('emptyTrades.hint')}</p>
                      </div>
                    ) : (
                      <div className="table-responsive" style={{ maxHeight: '100%' }}>
                        <table className="table table-hover mb-0">
                          <thead>
                            <tr>
                              <th>{t('table.date')}</th>
                              <th>{t('table.id')}</th>
                              <th>{t('table.symbol')}</th>
                              <th>{t('table.type')}</th>
                              <th>{t('table.openPrice')}</th>
                              <th>{t('table.closePrice')}</th>
                              <th>{t('table.profitLoss')}</th>
                              <th>{t('table.status')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dashboardData.recent_trades.map((trade: any, index: number) => (
                              <tr key={trade.id || index}>
                                <td>
                                  <small className="text-muted">
                                    {new Date(trade.created_at).toLocaleDateString(i18n.language)}
                                    {/* <br />
                                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                                      {new Date(trade.created_at).toLocaleTimeString()}
                                    </span> */}
                                  </small>
                                </td>
                                <td>
                                  <code className="small">#{trade.id}</code>
                                </td>
                                <td>
                                  {trade.symbol ? (
                                    <span className="badge bg-info">{trade.symbol}</span>
                                  ) : (
                                    <span className="text-muted">-</span>
                                  )}
                                </td>
                                <td>
                                  {trade.trade_type ? (
                                    <span className={`badge ${
                                      trade.trade_type.toLowerCase() === 'buy' ? 'bg-success' : 
                                      trade.trade_type.toLowerCase() === 'sell' ? 'bg-danger' : 
                                      'bg-secondary'
                                    }`}>
                                      {t(`tradeType.${trade.trade_type.toLowerCase()}`, {
                                        defaultValue: trade.trade_type,
                                      })}
                                    </span>
                                  ) : (
                                    <span className="text-muted">-</span>
                                  )}
                                </td>
                                <td>
                                  {trade.open_price ? formatCurrency(trade.open_price) : '-'}
                                </td>
                                <td>
                                  {trade.close_price ? (
                                    formatCurrency(trade.close_price)
                                  ) : (
                                    <span className="badge bg-warning text-dark">{t('tradeStatus.open')}</span>
                                  )}
                                </td>
                                <td>
                                  {trade.profit !== undefined && trade.profit !== null ? (
                                    <span className={trade.profit >= 0 ? 'text-success' : 'text-danger'}>
                                      <strong>
                                        {trade.profit >= 0 ? '+' : ''}{formatCurrency(trade.profit)}
                                      </strong>
                                    </span>
                                  ) : (
                                    <span className="text-muted">-</span>
                                  )}
                                </td>
                                <td>
                                  {trade.close_price === null || trade.close_price === undefined ? (
                                    <span className="badge bg-primary">{t('tradeStatus.open')}</span>
                                  ) : (
                                    <span className="badge bg-success">{t('tradeStatus.closed')}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Recent Transactions Tab */}
                {activeTab === 'transactions' && (
                  <div className="tab-pane fade show active">
                    {!dashboardData?.recent_transactions || dashboardData.recent_transactions.length === 0 ? (
                <div className="text-center py-4">
                  <i className="fas fa-receipt fa-3x text-muted mb-3"></i>
                        <h6 className="text-muted">{t('emptyTransactions.title')}</h6>
                        <p className="text-muted small">{t('emptyTransactions.hint')}</p>
                </div>
              ) : (
                <div className="table-responsive" style={{ maxHeight: '100%' }}>
                        <table className="table table-hover mb-0">
                    <thead>
                      <tr>
                        <th>{t('table.date')}</th>
                        <th>{t('table.type')}</th>
                        <th>{t('table.description')}</th>
                        <th>{t('table.amount')}</th>
                        <th>{t('table.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                            {dashboardData.recent_transactions.map((transaction: any, index: number) => (
                              <tr key={transaction.id || index}>
                          <td>
                            <small className="text-muted">
                              {new Date(transaction.created_at).toLocaleDateString(i18n.language)}
                                    <br />
                                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                                      {new Date(transaction.created_at).toLocaleTimeString(i18n.language)}
                                    </span>
                            </small>
                          </td>
                          <td>
                            <span className={`badge ${
                              transaction.type === 'deposit' ? 'bg-success' : 
                              transaction.type === 'withdraw' ? 'bg-danger' : 
                                    transaction.type === 'transfer' ? 'bg-info' :
                                    transaction.type === 'bonus' ? 'bg-warning' :
                                    'bg-secondary'
                            }`}>
                                    {transaction.type
                                      ? t(`txnType.${String(transaction.type).toLowerCase()}`, {
                                          defaultValue: transaction.type,
                                        })
                                      : t('na')}
                            </span>
                          </td>
                          <td className="text-wrap text-xs">{transaction.description || '-'}</td>
                          <td className={transaction.amount >= 0 ? 'text-success' : 'text-danger'}>
                            <strong>
                                    {transaction.amount >= 0 ? '+' : ''}{formatCurrency(transaction.amount || 0)}
                            </strong>
                          </td>
                          <td>
                            <span className={`badge ${
                              transaction.status === 'completed' ? 'bg-success' : 
                                    transaction.status === 'pending' ? 'bg-warning text-dark' : 
                                    transaction.status === 'failed' ? 'bg-danger' :
                                    'bg-secondary'
                            }`}>
                                    {transaction.status
                                      ? t(`txnStatus.${String(transaction.status).toLowerCase()}`, {
                                          defaultValue: transaction.status,
                                        })
                                      : t('na')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              </div>
            )}
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card" style={{ height: '100%' }}>
            <div className="card-header d-flex justify-content-between align-items-center h-10">
              <h5 className="mb-0">
                <i className="fas fa-chart-area me-2" aria-hidden="true"></i>
                {t('marketAnalysis')}
              </h5>
              <select
               className="px-3 py-1.5 text-xs border border-gray-300 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                value={selectedSymbol}
                onChange={(e) => setSelectedSymbol(e.target.value)}
              >
                {TRADING_SYMBOLS.map((symbol) => (
                  <option key={symbol.value} value={symbol.value}>
                    {symbol.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="card-body p-0" style={{ height: '450px' }}>
              <ErrorBoundary
                fallback={
                  <div className="text-center py-4">
                    <i className="fas fa-chart-area text-muted fa-2x mb-3"></i>
                    <p className="text-muted mb-0">{t('fallback.marketUnavailable')}</p>
                  </div>
                }
              >
                <SimpleTradingViewWidget 
                  symbol={selectedSymbol}
                  width={425}
                  height={450}
                  isTransparent={true}
                />
              </ErrorBoundary>
            </div>
          </div>
        </div>
      </div>

      <div className="row">
        <div className="col-12">
          <div className="card">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                <i className="fas fa-th me-2" aria-hidden="true"></i>
                {t('heatMap.title')}
              </h5>
              <small className="text-muted">{t('heatMap.subtitle')}</small>
            </div>
            <div className="card-body p-0" style={{ background: 'transparent' }}>
              <ErrorBoundary
                fallback={
                  <div className="text-center py-5">
                    <i className="fas fa-th text-muted fa-3x mb-3"></i>
                    <h6 className="text-muted">{t('fallback.heatMapUnavailable')}</h6>
                    <p className="text-muted small">{t('fallback.heatMapHint')}</p>
                  </div>
                }
              >
                <TradingViewHeatMap 
                  width="100%"
                  height={400}
                  isTransparent={true}
                  backgroundColor=""
                />
              </ErrorBoundary>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
