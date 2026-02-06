# Deploying to Render

This guide will help you deploy the Lucky Money frontend to Render.

## Prerequisites

1. A Render account (sign up at https://render.com)
2. Your contract addresses deployed on Base
3. (Optional) A WalletConnect Project ID from https://cloud.walletconnect.com

## Deployment Steps

### Option 1: Using render.yaml (Recommended)

1. **Push your code to GitHub**
   ```bash
   git add .
   git commit -m "Prepare for Render deployment"
   git push origin main
   ```

2. **Connect to Render**
   - Go to https://dashboard.render.com
   - Click "New +" → "Blueprint"
   - Connect your GitHub repository
   - Render will automatically detect the `render.yaml` file

3. **Configure Environment Variables**
   - In the Render dashboard, go to your service → Environment
   - Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (optional, can leave empty for demo)
   - Verify the contract addresses are set correctly:
     - `NEXT_PUBLIC_LUCKY_MONEY_ADDRESS=0xE63e804DA615F6b3fa88F9d5331344b9A67A945D`
     - `NEXT_PUBLIC_QUIZ_REWARD_ADDRESS=0x5E389da43d0b7B413Cd436bcC8ADF746C2094de2`

4. **Deploy**
   - Click "Create Blueprint" or "Apply"
   - Render will build and deploy your app automatically

### Option 2: Manual Setup

1. **Create a new Web Service**
   - Go to https://dashboard.render.com
   - Click "New +" → "Web Service"
   - Connect your GitHub repository

2. **Configure Build Settings**
   - **Name**: `lucky-money-frontend`
   - **Environment**: `Node`
   - **Region**: Choose closest to your users
   - **Branch**: `main` (or your default branch)
   - **Root Directory**: Leave empty (or set to `packages/frontend` if needed)
   - **Build Command**: `cd packages/frontend && npm install && npm run build`
   - **Start Command**: `cd packages/frontend && npm start`

3. **Set Environment Variables**
   - `NODE_VERSION`: `20.x`
   - `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`: (optional, leave empty for demo)
   - `NEXT_PUBLIC_LUCKY_MONEY_ADDRESS`: `0xE63e804DA615F6b3fa88F9d5331344b9A67A945D`
   - `NEXT_PUBLIC_QUIZ_REWARD_ADDRESS`: `0x5E389da43d0b7B413Cd436bcC8ADF746C2094de2`

4. **Deploy**
   - Click "Create Web Service"
   - Render will build and deploy your app

## Post-Deployment

1. **Get your app URL**
   - Render will provide a URL like `https://lucky-money-frontend.onrender.com`
   - You can also set a custom domain in the Render dashboard

2. **Test the deployment**
   - Visit your app URL
   - Test wallet connection
   - Test creating and claiming packets

## Troubleshooting

### Build fails
- Check the build logs in Render dashboard
- Ensure all dependencies are in `package.json`
- Verify Node version is set to 20.x

### Environment variables not working
- Make sure variables start with `NEXT_PUBLIC_` for client-side access
- Restart the service after adding new variables

### Wallet connection issues
- If you see WalletConnect errors, you can ignore them for demo purposes
- For production, get a Project ID from https://cloud.walletconnect.com

## Notes

- Render free tier spins down after 15 minutes of inactivity
- First request after spin-down may take 30-60 seconds
- For production, consider upgrading to a paid plan for always-on service
