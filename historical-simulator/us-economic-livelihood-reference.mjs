// Historical statistical controls, not local wages or personal bank records.
const livelihoodReference={
 version:1,id:"us-ncs-1999-scf-2001",
 wages:{year:1999,scope:"United States, private industry, all workers",source:"https://www.bls.gov/ocs/publications/pdf/united-states-supplemental-tables-1999.pdf",table:"Supplementary Table 2.1, printed page 27",percentiles:[10,25,50,75,90],rows:[
 {id:"cashier",label:"Cashiers",meanCents:792,cents:[558,600,700,812,1113]},
 {id:"stock-clerk",label:"Stock and inventory clerks",meanCents:1108,cents:[700,881,1059,1305,1522]},
 {id:"office-clerk",label:"General office clerks",meanCents:1093,cents:[750,852,1050,1275,1502]},
 {id:"bookkeeper",label:"Bookkeepers, accounting and auditing clerks",meanCents:1197,cents:[850,951,1175,1365,1625]},
 {id:"production-coordinator",label:"Production coordinators",meanCents:1494,cents:[804,1072,1469,1827,2199]}
 ]},
 liquidity:{year:2001,scope:"United States, SCF family economic units",source:"https://www.federalreserve.gov/pubs/bulletin/2003/0103lead.pdf",table:"Table 5B, printed page 13",asset:"transaction accounts",rows:[
 {id:"all",holdingBasisPoints:9090,conditionalMedianCents:400000},
 {id:"owner-occupied",holdingBasisPoints:9650,conditionalMedianCents:580000},
 {id:"renter-occupied",holdingBasisPoints:7930,conditionalMedianCents:120000}
 ],incomePercentileRows:[
 {start:0,end:20,holdingBasisPoints:7090,conditionalMedianCents:90000},
 {start:20,end:40,holdingBasisPoints:8940,conditionalMedianCents:190000},
 {start:40,end:60,holdingBasisPoints:9610,conditionalMedianCents:290000},
 {start:60,end:80,holdingBasisPoints:9880,conditionalMedianCents:530000},
 {start:80,end:90,holdingBasisPoints:9970,conditionalMedianCents:950000},
 {start:90,end:100,holdingBasisPoints:9920,conditionalMedianCents:2600000}
 ]}
};
export {livelihoodReference};
