// Tab switching functionality
function showTab(tabName, e) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));

    document.getElementById(tabName).classList.add('active');
    e.target.classList.add('active');
}

// ── Location selector state ───────────────────────────────────────
let selectedTaxRate    = 0;   // % — set by municipality picker
let selectedInsurance  = 0;   // $/yr — set by county picker
let currentState       = '';  // two-letter state code

document.addEventListener('DOMContentLoaded', function () {
    const stateSelect = document.getElementById('locationState');

    // Populate state <option>s from data.js
    STATES.forEach(function (pair) {
        const opt      = document.createElement('option');
        opt.value      = pair[0];
        opt.textContent = pair[1];
        stateSelect.appendChild(opt);
    });

    // When state changes: show city/county pickers, default to state averages
    stateSelect.addEventListener('change', function () {
        currentState = this.value;

        const muniGroup   = document.getElementById('municipalityGroup');
        const countyGroup = document.getElementById('countyGroup');

        if (!currentState) {
            muniGroup.style.display   = 'none';
            countyGroup.style.display = 'none';
            selectedTaxRate   = 0;
            selectedInsurance = 0;
            document.getElementById('taxRateInfo').textContent = '';
            document.getElementById('insRateInfo').textContent = '';
            return;
        }

        muniGroup.style.display   = 'block';
        countyGroup.style.display = 'block';

        // Default to state averages
        selectedTaxRate   = TAX_DATA[currentState].avg;
        selectedInsurance = INS_DATA[currentState].avg;

        document.getElementById('taxRateInfo').textContent =
            'Using state average: ' + selectedTaxRate.toFixed(2) + '%  \u2014  type a city name for a local estimate';
        document.getElementById('insRateInfo').textContent =
            'Using state average: $' + selectedInsurance.toLocaleString() + '/yr  \u2014  type a county name for a local estimate';

        // Clear any previous search text / dropdown
        document.getElementById('municipalitySearch').value = '';
        document.getElementById('countySearch').value        = '';
        document.getElementById('municipalityDropdown').style.display = 'none';
        document.getElementById('countyDropdown').style.display       = 'none';
    });

    // Wire up the two searchable dropdowns
    setupSearchable('municipalitySearch', 'municipalityDropdown', 'taxRateInfo', 'tax');
    setupSearchable('countySearch',       'countyDropdown',       'insRateInfo', 'insurance');
});

// Generic searchable-dropdown wiring.
// type === 'tax'       → reads TAX_DATA[state].cities,   updates selectedTaxRate
// type === 'insurance' → reads INS_DATA[state].counties, updates selectedInsurance
function setupSearchable(inputId, dropdownId, infoId, type) {
    const input    = document.getElementById(inputId);
    const dropdown = document.getElementById(dropdownId);
    const info     = document.getElementById(infoId);

    input.addEventListener('input', function () {
        if (!currentState) return;

        const query = this.value.toLowerCase().trim();

        if (!query) {
            dropdown.style.display = 'none';
            return;
        }

        const list    = type === 'tax' ? TAX_DATA[currentState].cities : INS_DATA[currentState].counties;
        const matches = list.filter(function (item) {
            return item[0].toLowerCase().includes(query);
        });

        dropdown.innerHTML = '';

        if (matches.length === 0) {
            dropdown.innerHTML     = '<div class="no-results">No results found</div>';
            dropdown.style.display = 'block';
            return;
        }

        matches.forEach(function (item) {
            const opt       = document.createElement('div');
            opt.className   = 'search-option';
            const valueText = type === 'tax'
                ? item[1].toFixed(2) + '%'
                : '$' + item[1].toLocaleString();
            opt.innerHTML   = '<span class="option-name">' + item[0] + '</span>' +
                              '<span class="option-value">' + valueText + '</span>';

            opt.addEventListener('click', function () {
                input.value = item[0];

                if (type === 'tax') {
                    selectedTaxRate = item[1];
                    info.textContent = item[0] + ': ' + item[1].toFixed(2) + '% property tax rate';
                } else {
                    selectedInsurance = item[1];
                    info.textContent = item[0] + ': $' + item[1].toLocaleString() + '/yr homeowners insurance';
                }

                dropdown.style.display = 'none';
            });

            dropdown.appendChild(opt);
        });

        dropdown.style.display = 'block';
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', function (e) {
        if (!input.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });

    // Close dropdown on Escape
    input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            dropdown.style.display = 'none';
        }
    });
}

// Format currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount);
}

// Format percentage
function formatPercent(value) {
    return value.toFixed(2) + '%';
}

// Calculate monthly payment for a loan
function calculateMonthlyPayment(principal, annualRate, years) {
    const monthlyRate = annualRate / 100 / 12;
    const numPayments = years * 12;

    if (monthlyRate === 0) {
        return principal / numPayments;
    }

    const payment = principal * (monthlyRate * Math.pow(1 + monthlyRate, numPayments)) /
        (Math.pow(1 + monthlyRate, numPayments) - 1);

    return payment;
}

// Get maximum DTI ratio based on loan type
function getMaxDTI(loanType) {
    switch (loanType) {
        case 'conventional':
            return 0.43; // 43%
        case 'fha':
            return 0.50; // 50%
        case 'va':
            return 0.41; // 41%
        case 'usda':
            return 0.43; // 43%
        default:
            return 0.43;
    }
}

// Calculate PMI (Private Mortgage Insurance)
function calculatePMI(loanAmount, homePrice, loanType) {
    const loanToValue = (loanAmount / homePrice) * 100;

    if (loanType === 'va' || loanType === 'usda') {
        return 0; // No PMI for VA and USDA loans
    }

    if (loanType === 'fha') {
        // FHA requires MIP regardless of down payment
        // Annual MIP is typically 0.85% for 30-year loans
        return (loanAmount * 0.0085) / 12;
    }

    if (loanType === 'conventional' && loanToValue > 80) {
        // PMI for conventional loans when LTV > 80%
        // Typically 0.5% annually
        return (loanAmount * 0.005) / 12;
    }

    return 0;
}

// Main calculation function — returns both conservative and qualification estimates
function calculateAffordability(formData) {
    const totalIncome = formData.grossIncome + formData.additionalIncome;

    const totalDebts = formData.carLoan + formData.studentLoan + formData.creditCard +
        formData.personalLoan + formData.childSupport + formData.otherDebts;

    const maxDTI = getMaxDTI(formData.loanType);

    // Conservative budget: 28% front-end (housing only, no debt subtraction)
    const conservativeBudget  = totalIncome * 0.28;
    // Qualification budget: back-end DTI minus existing debts
    const qualificationBudget = totalIncome * maxDTI - totalDebts;

    if (qualificationBudget <= 0) {
        return {
            error: true,
            message: 'Your current debt obligations are too high. Consider paying down existing debts before purchasing a home.'
        };
    }

    // --- shared setup --------------------------------------------------
    const monthlyRate      = formData.interestRate / 100 / 12;
    const numPayments      = formData.loanTerm * 12;
    const C                = formData.downPayment;  // total cash available (covers down payment + closing costs)
    const monthlyInsurance = formData.homeInsurance / 12;
    const taxRate          = formData.propertyTaxRate;
    const HOA              = formData.hoaFees;

    // k = monthly payment per $1 of loan principal
    let k;
    if (monthlyRate === 0) {
        k = 1 / numPayments;
    } else {
        k = (monthlyRate * Math.pow(1 + monthlyRate, numPayments)) /
            (Math.pow(1 + monthlyRate, numPayments) - 1);
    }

    // New formula using total cash available C (which covers down payment + 5% closing costs):
    // H = (budget - ins/12 - HOA + C*(k + p/12)) / (1.05*k + taxRate/1200 + 1.05*p/12)
    // After solving: closingCosts = 0.05*H, downPayment = C - 0.05*H, loan = H - downPayment
    function solveForHomePrice(budget, p) {
        const numerator   = budget - monthlyInsurance - HOA + C * (k + p / 12);
        const denominator = 1.05 * k + taxRate / 1200 + 1.05 * p / 12;
        return numerator / denominator;
    }

    // Solve for one estimate given a monthly housing budget.
    // isConservative: if true, enforce 20% down (no PMI)
    function solveEstimate(budget, isConservative) {
        let homePrice;

        if (isConservative) {
            // Conservative estimate: ALWAYS require 20% down (no PMI)
            // Solve with p=0, then cap at 4*C if needed to maintain 20% down
            const H_noPMI = solveForHomePrice(budget, 0);

            // To have exactly 20% down: downPayment = 0.2*H
            // With C = downPayment + 0.05*H, we get: C = 0.2*H + 0.05*H = 0.25*H
            // Therefore: H ≤ 4*C for 20% down constraint
            homePrice = Math.min(H_noPMI, 4 * C);
        } else {
            // Qualification estimate: use normal PMI logic
            if (formData.loanType === 'conventional') {
                const H_with_pmi = solveForHomePrice(budget, 0.005);
                // PMI applies when LTV > 80%, which occurs when H > 4*C
                homePrice = (H_with_pmi > 4 * C)
                    ? H_with_pmi                          // LTV > 80% — PMI applies
                    : solveForHomePrice(budget, 0);       // LTV <= 80% — no PMI
            } else if (formData.loanType === 'fha') {
                homePrice = solveForHomePrice(budget, 0.0085);
            } else {
                homePrice = solveForHomePrice(budget, 0);
            }
        }

        if (homePrice <= 0) return null;

        const closingCosts = homePrice * 0.05;
        const downPayment  = C - closingCosts;
        const loanAmount   = Math.max(homePrice - downPayment, 0);

        const principalAndInterest = loanAmount > 0
            ? calculateMonthlyPayment(loanAmount, formData.interestRate, formData.loanTerm)
            : 0;
        const monthlyPropertyTax   = (homePrice * taxRate) / 1200;
        const monthlyPMI           = calculatePMI(loanAmount, homePrice, formData.loanType);
        const totalMonthlyPayment  = principalAndInterest + monthlyPropertyTax +
            monthlyInsurance + monthlyPMI + HOA;

        return {
            homePrice,
            loanAmount,
            downPayment,
            closingCosts,
            totalCashNeeded: C,  // this is what the user provided
            monthlyPayments: {
                principalInterest: principalAndInterest,
                propertyTax:       monthlyPropertyTax,
                insurance:         monthlyInsurance,
                hoa:               HOA,
                pmi:               monthlyPMI,
                total:             totalMonthlyPayment
            },
            hasPMI: monthlyPMI > 0
        };
    }

    const conservative  = solveEstimate(conservativeBudget, true);   // 28% budget, 20% down required (no PMI)
    const balanced      = solveEstimate(conservativeBudget, false);  // 28% budget, PMI allowed
    const qualification = solveEstimate(qualificationBudget, false); // 43% DTI budget, PMI allowed

    if (!qualification) {
        return {
            error: true,
            message: 'Based on your inputs, the calculator cannot determine an affordable home price. Review your debt obligations and income.'
        };
    }

    // Ratios for the badge at the bottom of each column
    const conservativeFrontEnd = conservative
        ? (conservative.monthlyPayments.total / totalIncome) * 100
        : 0;
    const balancedFrontEnd = balanced
        ? (balanced.monthlyPayments.total / totalIncome) * 100
        : 0;
    const qualificationDTI = ((totalDebts + qualification.monthlyPayments.total) / totalIncome) * 100;

    return {
        error: false,
        totalIncome,
        totalDebts,
        conservative,   // may be null if budget is too small
        balanced,       // 28% budget with PMI allowed
        qualification,
        ratios: {
            conservativeFrontEnd,
            balancedFrontEnd,
            qualificationDTI,
            maxDTI: maxDTI * 100
        }
    };
}

// Form submission handler
document.getElementById('affordabilityForm').addEventListener('submit', function (e) {
    e.preventDefault();

    // Collect form data
    const formData = {
        grossIncome: parseFloat(document.getElementById('grossIncome').value) || 0,
        employmentType: document.getElementById('employmentType').value,
        additionalIncome: parseFloat(document.getElementById('additionalIncome').value) || 0,
        carLoan: parseFloat(document.getElementById('carLoan').value) || 0,
        studentLoan: parseFloat(document.getElementById('studentLoan').value) || 0,
        creditCard: parseFloat(document.getElementById('creditCard').value) || 0,
        personalLoan: parseFloat(document.getElementById('personalLoan').value) || 0,
        childSupport: parseFloat(document.getElementById('childSupport').value) || 0,
        otherDebts: parseFloat(document.getElementById('otherDebts').value) || 0,
        downPayment: parseFloat(document.getElementById('downPayment').value) || 0,
        creditScore: parseFloat(document.getElementById('creditScore').value) || 0,
        interestRate: parseFloat(document.getElementById('interestRate').value) || 0,
        loanTerm: parseInt(document.getElementById('loanTerm').value) || 30,
        loanType: document.getElementById('loanType').value,
        propertyTaxRate: selectedTaxRate,
        homeInsurance:  selectedInsurance,
        hoaFees: parseFloat(document.getElementById('hoaFees').value) || 0
    };

    // Validate required fields
    if (!currentState) {
        alert('Please select your state to estimate property tax and insurance.');
        return;
    }

    if (formData.grossIncome === 0) {
        alert('Please enter your gross monthly income.');
        return;
    }

    if (formData.downPayment === 0) {
        alert('Please enter your available cash for down payment.');
        return;
    }

    // Calculate affordability
    const results = calculateAffordability(formData);

    if (results.error) {
        alert(results.message);
        return;
    }

    // Display results
    displayResults(results);
});

// Display results
function displayResults(results) {
    document.getElementById('results').style.display = 'block';
    document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Populate one column given an id-prefix and an estimate object
    function populate(prefix, estimate) {
        document.getElementById(prefix + '-maxHomePrice').textContent  = formatCurrency(estimate.homePrice);
        document.getElementById(prefix + '-loanAmount').textContent    = formatCurrency(estimate.loanAmount);
        document.getElementById(prefix + '-downPayment').textContent   = formatCurrency(estimate.downPayment);
        document.getElementById(prefix + '-closingCosts').textContent  = formatCurrency(estimate.closingCosts);
        document.getElementById(prefix + '-totalCash').textContent     = formatCurrency(estimate.totalCashNeeded);
        document.getElementById(prefix + '-pi').textContent            = formatCurrency(estimate.monthlyPayments.principalInterest);
        document.getElementById(prefix + '-tax').textContent           = formatCurrency(estimate.monthlyPayments.propertyTax);
        document.getElementById(prefix + '-ins').textContent           = formatCurrency(estimate.monthlyPayments.insurance);
        document.getElementById(prefix + '-hoa').textContent           = formatCurrency(estimate.monthlyPayments.hoa);
        document.getElementById(prefix + '-total').textContent         = formatCurrency(estimate.monthlyPayments.total);

        // Always show PMI row (even if $0)
        const pmiRow = document.getElementById(prefix + '-pmiRow');
        pmiRow.style.display = 'flex';
        document.getElementById(prefix + '-pmi').textContent = formatCurrency(estimate.monthlyPayments.pmi);
    }

    // Conservative column — hide entirely if the budget was too small to produce a result
    const conservativeColumn = document.getElementById('conservativeColumn');
    if (results.conservative) {
        conservativeColumn.style.display = 'block';
        populate('conservative', results.conservative);
        document.getElementById('conservative-frontEndRatio').textContent =
            formatPercent(results.ratios.conservativeFrontEnd);
    } else {
        conservativeColumn.style.display = 'none';
    }

    // Balanced column — always present
    const balancedColumn = document.getElementById('balancedColumn');
    if (results.balanced) {
        balancedColumn.style.display = 'block';
        populate('balanced', results.balanced);
        document.getElementById('balanced-frontEndRatio').textContent =
            formatPercent(results.ratios.balancedFrontEnd);
    } else {
        balancedColumn.style.display = 'none';
    }

    // Qualification column — always present
    populate('qualification', results.qualification);
    document.getElementById('qualification-dtiRatio').textContent =
        formatPercent(results.ratios.qualificationDTI);
    document.getElementById('qualification-maxDti').textContent =
        '(max ' + formatPercent(results.ratios.maxDTI) + ')';
    document.getElementById('maxDtiUsed').textContent =
        formatPercent(results.ratios.maxDTI);

    // PMI assumption note — show if any estimate has PMI
    const hasPmi = (results.conservative && results.conservative.hasPMI) ||
                   (results.balanced && results.balanced.hasPMI) ||
                   results.qualification.hasPMI;
    document.getElementById('pmiAssumption').style.display = hasPmi ? 'block' : 'none';
}

// Form reset handler
document.getElementById('affordabilityForm').addEventListener('reset', function () {
    document.getElementById('results').style.display = 'none';

    // Reset location selectors back to initial state
    document.getElementById('locationState').value               = '';
    document.getElementById('municipalityGroup').style.display  = 'none';
    document.getElementById('countyGroup').style.display        = 'none';
    document.getElementById('municipalitySearch').value          = '';
    document.getElementById('countySearch').value                = '';
    document.getElementById('municipalityDropdown').style.display = 'none';
    document.getElementById('countyDropdown').style.display       = 'none';
    document.getElementById('taxRateInfo').textContent           = '';
    document.getElementById('insRateInfo').textContent           = '';
    selectedTaxRate   = 0;
    selectedInsurance = 0;
    currentState      = '';
});
