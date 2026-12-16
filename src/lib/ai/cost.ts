// Estimated cost per request (tokens × public list prices). Used for usage logging and the admin dashboard.
/** USD per token (input, output). Used for cost estimates in the admin dashboard. */
const PRICE: Record<string, [number, number]> = {
  'gpt-5.4-mini': [0.75e-6, 4.5e-6], 'gpt-5.4': [2.5e-6, 15e-6], 'gpt-5.4-nano': [0.2e-6, 1.25e-6], 'gpt-5.5': [5e-6, 30e-6],
  'gpt-5-mini': [0.25e-6, 2e-6], 'gpt-5': [1.25e-6, 10e-6], 'gpt-4.1-mini': [0.4e-6, 1.6e-6], 'gpt-4o-mini': [0.15e-6, 0.6e-6],
};
export const costUsd = (model: string, inTok: number, outTok: number) => { const [i, o] = PRICE[model.replace(/^openai\//, '')] ?? [2.5e-6, 15e-6]; return inTok * i + outTok * o; };

