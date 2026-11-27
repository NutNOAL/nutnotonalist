// Bounded runs resume from the cursor persisted by each successful batch.
export async function runRecovery(wallet,{rounds=10,stop=()=>false,progress=()=>{}}={}){
 if(!Number.isInteger(rounds)||rounds<1||rounds>20)throw Error('Choose 1–20 recovery batches.');
 if(!wallet.state.seedRecovery)throw Error('Import a recovery phrase first.');
 let completed=0;
 while(completed<rounds&&!stop()){
  const result=await wallet.scanSeed();completed++;
  progress('Batch '+completed+' of '+rounds+'. '+result);
 }
 return (stop()?'Paused':'Batch run finished')+'. '+completed+' batches scanned. Progress saved. Continue for older activity; this does not prove all funds were found.';
}
