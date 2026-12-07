
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title RWA Real Estate Asset Registry
 * @author Walkerbill
 *
 * @notice
 * Proof-of-concept registry for screening physical real-estate
 * assets for a potential tokenization workflow.
 *
 * @dev
 * This contract does NOT implement ERC-20, ERC-721, or a
 * regulated security token.
 *
 * It demonstrates how simplified property underwriting and
 * geographic-risk screening decisions can be validated
 * and recorded on-chain.
 *
 * No actual tokens are minted or transferred.
 */
contract RWAPropertyToken {

    // ========================================================
    // MODEL PARAMETERS
    // ========================================================

    // Properties with risk scores >= 4 fail screening.
    uint8 public constant HIGH_RISK_THRESHOLD = 4;

    // Illustrative denomination: one theoretical token = GHS 100.
    uint256 public constant TOKEN_PRICE_GHS = 100;

    // ========================================================
    // PROPERTY ASSET STRUCTURE
    // ========================================================

    struct PropertyAsset {

        string propertyId;

        string location;

        uint256 marketValueGHS;

        uint8 zoningRiskScore;

        uint256 totalTokensEligible;

        bool isEligible;
    }

    // ========================================================
    // ADMINISTRATOR
    // ========================================================

    // The address deploying the contract becomes the administrator.
    address public immutable ecosystemAdmin;

    // ========================================================
    // ASSET REGISTRY
    // ========================================================

    mapping(string => PropertyAsset)
        public tokenizedProperties;

    // ========================================================
    // EVENTS
    // ========================================================

    event AssetRegistered(
        string indexed propertyId,
        uint256 marketValueGHS,
        uint256 totalTokensEligible,
        bool eligibilityStatus
    );

    event AssetRejected(
        string indexed propertyId,
        uint8 riskScore,
        string reason
    );

    // ========================================================
    // ACCESS CONTROL
    // ========================================================

    modifier onlyAdmin() {

        require(
            msg.sender == ecosystemAdmin,
            "Only the ecosystem admin can register assets"
        );

        _;
    }

    // ========================================================
    // CONSTRUCTOR
    // ========================================================

    constructor() {

        ecosystemAdmin = msg.sender;
    }

    // ========================================================
    // PROPERTY REGISTRATION AND SCREENING
    // ========================================================

    /**
     * @notice
     * Validates and registers an eligible property asset.
     *
     * @dev
     * The contract checks:
     *
     * 1. Property ID and location are not empty.
     * 2. Market value is greater than zero.
     * 3. Risk score is between 1 and 5.
     * 4. Property ID has not already been registered.
     * 5. Geographic-risk screening threshold is satisfied.
     * 6. Property value is divisible by the token denomination.
     * 7. Proposed token quantity matches the valuation model.
     *
     * This is a research and technical prototype.
     * It does not issue actual blockchain tokens.
     */

    function registerPropertyAsset(
        string memory _id,
        string memory _location,
        uint256 _valueGHS,
        uint8 _riskScore,
        uint256 _proposedTokenQuantity
    )
        external
        onlyAdmin
    {

        // ----------------------------------------------------
        // 1. VALIDATE PROPERTY IDENTIFICATION
        // ----------------------------------------------------

        require(
            bytes(_id).length > 0,
            "Property ID cannot be empty"
        );

        require(
            bytes(_location).length > 0,
            "Location cannot be empty"
        );

        // ----------------------------------------------------
        // 2. VALIDATE MARKET VALUE
        // ----------------------------------------------------

        require(
            _valueGHS > 0,
            "Market value must be greater than zero"
        );

        // ----------------------------------------------------
        // 3. VALIDATE GEOGRAPHIC RISK SCORE
        // ----------------------------------------------------

        require(
            _riskScore >= 1 && _riskScore <= 5,
            "Risk score must be between 1 and 5"
        );

        // ----------------------------------------------------
        // 4. PREVENT DUPLICATE PROPERTY REGISTRATION
        // ----------------------------------------------------

        require(
            bytes(tokenizedProperties[_id].propertyId).length == 0,
            "Property already registered"
        );

        // ----------------------------------------------------
        // 5. GEOGRAPHIC-RISK SCREENING GATE
        // ----------------------------------------------------

        if (_riskScore >= HIGH_RISK_THRESHOLD) {

            emit AssetRejected(
                _id,
                _riskScore,
                "Asset failed prototype geospatial risk screening"
            );

            // Rejected properties are not registered.
            return;
        }

        // ----------------------------------------------------
        // 6. VALIDATE TOKEN DENOMINATION
        // ----------------------------------------------------
        //
        // One theoretical token represents GHS 100.
        // The property value must divide exactly by 100.
        //
        // This prevents fractional-token calculations
        // through integer division.
        // ----------------------------------------------------

        require(
            _valueGHS % TOKEN_PRICE_GHS == 0,
            "Property value must be divisible by token denomination"
        );

        // ----------------------------------------------------
        // 7. CALCULATE EXPECTED TOKEN QUANTITY
        // ----------------------------------------------------

        uint256 expectedTokens =
            _valueGHS / TOKEN_PRICE_GHS;

        // ----------------------------------------------------
        // 8. VALIDATE PROPOSED TOKEN QUANTITY
        // ----------------------------------------------------

        require(
            _proposedTokenQuantity == expectedTokens,
            "Token quantity does not match valuation model"
        );

        // ----------------------------------------------------
        // 9. REGISTER ELIGIBLE PROPERTY
        // ----------------------------------------------------

        tokenizedProperties[_id] = PropertyAsset({

            propertyId: _id,

            location: _location,

            marketValueGHS: _valueGHS,

            zoningRiskScore: _riskScore,

            totalTokensEligible: _proposedTokenQuantity,

            isEligible: true
        });

        // ----------------------------------------------------
        // 10. EMIT SUCCESSFUL REGISTRATION EVENT
        // ----------------------------------------------------

        emit AssetRegistered(
            _id,
            _valueGHS,
            _proposedTokenQuantity,
            true
        );
    }
}
