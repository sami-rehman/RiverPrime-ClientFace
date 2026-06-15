const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');

// Load environment variables first (explicit path so cwd does not matter)
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

// Get backend URL based on region from environment variable
const getBackendUrl = () => {
  // Priority 1: Direct API URL override
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  
  // Priority 2: Region-based URL
  const region = process.env.REACT_APP_REGION || 'sm';
  const regionMap = {
    eu: 'https://be.riverprime.eu',
    mu: 'https://be.riverprime.mu',
    my: 'https://be.riverprime.my',
    sm: 'https://be.salamfx.com',
    svg: 'https://be.riverex.com',
  };
  
  const backendUrl = regionMap[region] || regionMap.sm;
  console.log(`🔧 Webpack Config - Region: ${region}, Backend URL: ${backendUrl}`);
  return backendUrl;
};

const backendUrl = getBackendUrl();
const region = process.env.REACT_APP_REGION || 'sm';
const apiUrl = process.env.REACT_APP_API_URL || '';

console.log('🌍 Build Configuration:');
console.log('   Region:', region);
console.log('   Backend URL:', backendUrl);
console.log('   API URL:', apiUrl || '(using region-based URL)');

module.exports = {
  entry: './index.tsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].[contenthash].js',
    chunkFilename: '[name].[contenthash].js',
    publicPath: '/',
    clean: true,
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js', '.jsx'],
  },
  optimization: {
    splitChunks: {
      chunks: 'all',
      maxSize: 200000,
      cacheGroups: {
        react: {
          test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/,
          name: 'react',
          chunks: 'all',
          priority: 20,
        },
        bootstrap: {
          test: /[\\/]node_modules[\\/]bootstrap[\\/]/,
          name: 'bootstrap',
          chunks: 'all',
          priority: 15,
        },
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendors',
          chunks: 'all',
          priority: 10,
          maxSize: 150000,
        },
        common: {
          name: 'common',
          minChunks: 2,
          chunks: 'all',
          priority: 5,
          maxSize: 150000,
        },
      },
    },
    usedExports: true,
    sideEffects: false,
    minimize: true,
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: { presets: ['@babel/preset-env', '@babel/preset-react'] },
        },
      },
      {
        test: /\.(ts|tsx)$/,
        exclude: /node_modules/,
        use: 'ts-loader',
      },
      { 
        test: /\.css$/, 
        use: [
          'style-loader', 
          'css-loader', 
          'postcss-loader'
        ] 
      },
    ],
  },
  plugins: [
    new webpack.DefinePlugin({
      'process.env.REACT_APP_REGION': JSON.stringify(process.env.REACT_APP_REGION || 'sm'),
      'process.env.REACT_APP_API_URL': JSON.stringify(process.env.REACT_APP_API_URL || ''),
      'process.env.REACT_APP_ENVIRONMENT': JSON.stringify(process.env.REACT_APP_ENVIRONMENT || ''),
      'process.env.REACT_APP_SHUFTIPRO_CLIENT_ID': JSON.stringify(process.env.REACT_APP_SHUFTIPRO_CLIENT_ID || ''),
      'process.env.REACT_APP_SHUFTIPRO_SECRET_KEY': JSON.stringify(process.env.REACT_APP_SHUFTIPRO_SECRET_KEY || ''),
      'process.env.REACT_APP_SHUFTIPRO_BASE_URL': JSON.stringify(process.env.REACT_APP_SHUFTIPRO_BASE_URL || ''),
      'process.env.REACT_APP_SHUFTIPRO_CALLBACK_URL': JSON.stringify(process.env.REACT_APP_SHUFTIPRO_CALLBACK_URL || ''),
    }),
    new HtmlWebpackPlugin({
      template: path.resolve(__dirname, 'public/index.html'),
    }),

    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.resolve(__dirname, 'public/static'),
          to: path.resolve(__dirname, 'dist/static'),
          noErrorOnMissing: true,
        },
        {
          from: path.resolve(__dirname, 'public/env-config.js'),
          to: path.resolve(__dirname, 'dist/env-config.js'),
          noErrorOnMissing: true,
        },
      ],
    }),

  ],
  devServer: {
    port: 8081,
    static: { directory: path.resolve(__dirname, 'public') },
    historyApiFallback: true,
    host: '0.0.0.0',
    hot: true,
    allowedHosts: [
      'localhost',
      '.riverprime.eu',
      '.salamfx.com',
      process.env.ADMIN_PORTAL_DOMAIN || 'portal.riverprime.eu',
      'ma.riverprime.eu',
      'be.riverprime.eu',
      'be.salamfx.com',
    ],
    client: {
      overlay: false,
      webSocketURL: 'auto://0.0.0.0:0/ws'
    },
    proxy: [
      {
        context: ['/api'],
        target: backendUrl,
        changeOrigin: true,
        secure: false,
      },
      {
        context: ['/uploads'],
        target: backendUrl,
        changeOrigin: true,
        secure: false,
      },
    ],
  },
  mode: 'development',
};