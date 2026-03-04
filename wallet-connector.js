import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';

// Export them to the global window object so app.js can use them
if (typeof window !== 'undefined') {
    window.createAppKit = createAppKit;
    window.EthersAdapter = EthersAdapter;
}
